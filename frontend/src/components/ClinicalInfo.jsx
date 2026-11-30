
import { useEffect, useMemo, useState } from 'react';
import './ClinicalInfo.css';

// =====================================================
// INITIAL FORM DATA
// =====================================================

const getLocalDateString = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const initialClinicalData = {
  indication: 'NVAF',
  diagnosisDate: '',
  treatmentStatus: 'Newly diagnosed',
  currentAnticoagulant: 'None',
  switchingReason: '',

  afType: 'Paroxysmal',

  heartFailure: 'Unknown',
  hypertension: 'Unknown',
  diabetes: 'Unknown',
  strokeHistory: 'Unknown',
  vascularDisease: 'Unknown',

  hasbledHypertension: 'Unknown',
  hasbledRenal: 'Unknown',
  hasbledLiver: 'Unknown',
  hasbledStroke: 'Unknown',
  hasbledBleeding: 'Unknown',
  hasbledLabileINR: 'Unknown',
  hasbledDrugs: 'Unknown',
  hasbledAlcohol: 'Unknown',

  activeCancer: 'Unknown',
  uncontrolledHypertension: 'Unknown',
  anemia: 'Unknown',
  bleedingHistory: 'Unknown',
  renalDysfunction: 'Unknown',

  vteType: 'Proximal DVT',
  provokingFactor: 'Unknown',
  previousVTE: 'Unknown',

  chronicCardiopulmonary: 'Unknown',
  oxygenSaturation: '',
  hestiaInstability: 'Unknown',
  hestiaThrombolysis: 'Unknown',
  hestiaBleeding: 'Unknown',
  hestiaOxygen: 'Unknown',
  hestiaRecurrentPE: 'Unknown',
  hestiaPain: 'Unknown',
  hestiaSocial: 'Unknown',
  hestiaRenal: 'Unknown',
  hestiaLiver: 'Unknown',
  hestiaPregnancy: 'Unknown',
  hestiaHIT: 'Unknown',

  lvtCause: 'Post-MI',
  lvef: '',
  thrombusLocation: 'Apical',
  thrombusMorphology: 'Unknown',
  imagingMethod: 'Echocardiography',
  imagingDate: '',
  previousEmbolism: 'Unknown',
  followUpImaging: 'Unknown',
  followUpImagingDate: '',

  mechanicalValve: 'Unknown',
  rheumaticMitralStenosis: 'Unknown',
  activeMajorBleeding: 'Unknown',
  pregnancy: 'Unknown',
  antiphospholipidSyndrome: 'Unknown'
};

const indicationOptions = [
  {
    value: 'NVAF',
    title: 'NVAF',
    subtitle: 'Non-valvular atrial fibrillation',
    icon: '♡'
  },
  {
    value: 'DVT',
    title: 'DVT',
    subtitle: 'Deep vein thrombosis',
    icon: '↗'
  },
  {
    value: 'PE',
    title: 'PE',
    subtitle: 'Pulmonary embolism',
    icon: '♧'
  },
  {
    value: 'LVT',
    title: 'LVT',
    subtitle: 'Left ventricular thrombus',
    icon: '♥'
  }
];

const yesNoUnknown = [
  { value: 'Yes', label: 'Yes' },
  { value: 'No', label: 'No' },
  { value: 'Unknown', label: 'Unknown' }
];

// =====================================================
// REUSABLE FORM COMPONENTS
// =====================================================

function SelectField({
  label,
  name,
  value,
  onChange,
  options,
  required = false,
  help
}) {
  return (
    <div className="ci-field">

      <label htmlFor={`ci-${name}`}>
        {label}
        {required && <span className="ci-required"> *</span>}
      </label>

      <select
        id={`ci-${name}`}
        name={name}
        value={value}
        onChange={(e) => onChange(name, e.target.value)}
      >
        {options.map(option => (
          <option
            key={option.value}
            value={option.value}
          >
            {option.label}
          </option>
        ))}
      </select>

      {help && (
        <small className="ci-help">{help}</small>
      )}

    </div>
  );
}

function YesNoField({
  label,
  name,
  value,
  onChange,
  help
}) {
  return (
    <div className="ci-field">

      <label htmlFor={`ci-${name}`}>
        {label}
      </label>

      <select
        id={`ci-${name}`}
        value={value}
        onChange={(e) => onChange(name, e.target.value)}
      >
        {yesNoUnknown.map(option => (
          <option
            key={option.value}
            value={option.value}
          >
            {option.label}
          </option>
        ))}
      </select>

      {help && (
        <small className="ci-help">{help}</small>
      )}

    </div>
  );
}

function NumberField({
  label,
  name,
  value,
  onChange,
  unit,
  min,
  max,
  step = 1,
  required = false,
  placeholder = ''
}) {
  return (
    <div className="ci-field">

      <label htmlFor={`ci-${name}`}>
        {label}
        {required && <span className="ci-required"> *</span>}
      </label>

      <div className="ci-input-unit">

        <input
          id={`ci-${name}`}
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          placeholder={placeholder}
          onChange={(e) => onChange(name, e.target.value)}
        />

        {unit && <span>{unit}</span>}

      </div>

    </div>
  );
}

function DateField({
  label,
  name,
  value,
  onChange,
  required = false,
  allowFuture = false
}) {
  return (
    <div className="ci-field">

      <label htmlFor={`ci-${name}`}>
        {label}
        {required && <span className="ci-required"> *</span>}
      </label>

      <input
        id={`ci-${name}`}
        type="date"
        value={value}
        max={allowFuture ? undefined : getLocalDateString()}
        min={allowFuture ? getLocalDateString() : undefined}
        onChange={(e) => onChange(name, e.target.value)}
      />

    </div>
  );
}

function SectionHeading({ title, description }) {
  return (
    <div className="ci-section-heading">
      <div>
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
    </div>
  );
}

function ScoreCard({
  title,
  score,
  status,
  description,
  pending = false
}) {
  return (
    <div className="ci-score-card">

      <div className="ci-score-top">
        <strong>{title}</strong>

        <span className={`ci-score-status ${
          pending ? 'pending' :
          status === 'High' ? 'danger' :
          ['Intermediate', 'Moderate', 'Consider'].includes(status) ? 'warning' :
          'success'
        }`}>
          {pending ? 'Incomplete' : status}
        </span>
      </div>

      <div className="ci-score-number">
        {score === null ? '--' : score}
      </div>

      <p>{description}</p>

    </div>
  );
}

// =====================================================
// MAIN COMPONENT
// =====================================================

function ClinicalInfo({
  patientData = {},
  initialData,
  onBack,
  onNext,
  onDraftChange
}) {

  const [form, setForm] = useState(() => ({
    ...initialClinicalData,
    ...(initialData || {})
  }));

  const [error, setError] = useState('');

  useEffect(() => {
    onDraftChange?.(form);
  }, [form]);

  // ===================================================
  // UPDATE FORM
  // ===================================================

  const update = (name, value) => {
    setForm(prev => ({
      ...prev,
      [name]: value
    }));

    setError('');
  };

  const updateIndication = (value) => {
    setForm(prev => ({
      ...prev,
      indication: value
    }));

    setError('');
  };

  // ===================================================
  // PATIENT DETAILS
  // ===================================================

  const age = patientData.age === '' || patientData.age == null
    ? NaN
    : Number(patientData.age);

  const rawSex = String(patientData.sex || '').trim().toLowerCase();
  const sex = ['male', 'm'].includes(rawSex)
    ? 'male'
    : ['female', 'f'].includes(rawSex)
      ? 'female'
      : 'unknown';

  const rawSBP = patientData.sbp === '' || patientData.sbp == null
    ? NaN
    : Number(patientData.sbp);
  const patientSBP = Number.isFinite(rawSBP) && rawSBP >= 50 && rawSBP <= 300
    ? rawSBP
    : NaN;

  const rawHeartRate = patientData.heartRate === '' || patientData.heartRate == null
    ? NaN
    : Number(patientData.heartRate);
  const patientHeartRate = Number.isFinite(rawHeartRate) && rawHeartRate > 0 && rawHeartRate <= 300
    ? rawHeartRate
    : NaN;

  const rawCrCl = patientData.crcl === '' || patientData.crcl == null || patientData.crcl === '--'
    ? NaN
    : Number(patientData.crcl);
  const patientCrCl = Number.isFinite(rawCrCl) && rawCrCl > 0 && rawCrCl <= 250
    ? rawCrCl
    : NaN;

  const rawOxygen = form.oxygenSaturation === '' || form.oxygenSaturation == null
    ? NaN
    : Number(form.oxygenSaturation);
  const oxygen = Number.isFinite(rawOxygen) && rawOxygen >= 0 && rawOxygen <= 100
    ? rawOxygen
    : NaN;

  // ===================================================
  // CHA2DS2-VASc SCORE
  // NVAF ONLY
  // ===================================================

  const cha2ds2vasc = useMemo(() => {
    const fields = ['heartFailure', 'hypertension', 'diabetes', 'strokeHistory', 'vascularDisease'];
    const complete = fields.every(field => ['Yes', 'No'].includes(form[field]));

    if (!Number.isFinite(age) || age < 18 || age > 120 || !complete || !['male', 'female'].includes(sex)) {
      return { score: null, status: 'Incomplete', complete: false, components: null };
    }

    const components = {
      heartFailure: form.heartFailure === 'Yes' ? 1 : 0,
      hypertension: form.hypertension === 'Yes' ? 1 : 0,
      age75OrOlder: age >= 75 ? 2 : 0,
      diabetes: form.diabetes === 'Yes' ? 1 : 0,
      strokeTIAThromboembolism: form.strokeHistory === 'Yes' ? 2 : 0,
      vascularDisease: form.vascularDisease === 'Yes' ? 1 : 0,
      age65To74: age >= 65 && age < 75 ? 1 : 0,
      femaleSex: sex === 'female' ? 1 : 0
    };
    const score = Object.values(components).reduce((sum, value) => sum + value, 0);
    // Sex-specific treatment thresholds: men 0/1/≥2; women 1/2/≥3.
    const nonSexScore = score - components.femaleSex;
    const status = nonSexScore >= 2 ? 'Recommended' : nonSexScore === 1 ? 'Consider' : 'Low';

    return { score, status, complete: true, components, nonSexScore };
  }, [form, age, sex]);

  // ===================================================
  // HAS-BLED SCORE
  // NVAF ONLY
  // ===================================================

  const hasbled = useMemo(() => {
    const onWarfarin = form.currentAnticoagulant === 'Warfarin';
    const fields = [
      'hasbledRenal', 'hasbledLiver', 'hasbledStroke',
      'hasbledBleeding', 'hasbledDrugs', 'hasbledAlcohol'
    ];
    // SBP >160 is derived from Patient Details when available; otherwise require the manual response.
    if (!Number.isFinite(patientSBP)) fields.push('hasbledHypertension');
    if (onWarfarin) fields.push('hasbledLabileINR');
    const complete = fields.every(field => ['Yes', 'No'].includes(form[field]));

    if (!Number.isFinite(age) || age < 18 || age > 120 || !complete) {
      return { score: null, status: 'Incomplete', complete: false, components: null };
    }

    // If a current SBP is supplied, use the validated >160 mmHg threshold;
    // otherwise use the explicitly recorded clinical response.
    const hypertensionPoint = Number.isFinite(patientSBP)
      ? (patientSBP > 160 ? 1 : 0)
      : (form.hasbledHypertension === 'Yes' ? 1 : 0);

    const components = {
      uncontrolledHypertension: hypertensionPoint,
      abnormalRenalFunction: form.hasbledRenal === 'Yes' ? 1 : 0,
      abnormalLiverFunction: form.hasbledLiver === 'Yes' ? 1 : 0,
      previousStroke: form.hasbledStroke === 'Yes' ? 1 : 0,
      bleedingHistoryOrPredisposition: form.hasbledBleeding === 'Yes' ? 1 : 0,
      labileINR: onWarfarin && form.hasbledLabileINR === 'Yes' ? 1 : 0,
     ageOver65: age > 65 ? 1 : 0,
      antiplateletOrNSAID: form.hasbledDrugs === 'Yes' ? 1 : 0,
      excessiveAlcohol: form.hasbledAlcohol === 'Yes' ? 1 : 0
    };
    const score = Object.values(components).reduce((sum, value) => sum + value, 0);
    const status = score >= 3 ? 'High' : score >= 1 ? 'Moderate' : 'Low';
    return { score, status, complete: true, components };
  }, [form, age, patientSBP]);

  // ===================================================
  // VTE-BLEED SCORE
  // DVT / PE
  // ===================================================

  const vteBleed = useMemo(() => {
    const hasValidSBP = Number.isFinite(patientSBP) && patientSBP > 0;
    const sexComplete = ['male', 'female'].includes(sex);
    const maleHTNComplete = sex !== 'male' || hasValidSBP || ['Yes', 'No'].includes(form.uncontrolledHypertension);
    // VTE-BLEED uses renal dysfunction defined by GFR <60 mL/min; Cockcroft-Gault CrCl is not silently substituted.
    const renalComplete = ['Yes', 'No'].includes(form.renalDysfunction);
    const complete =
      ['Yes', 'No'].includes(form.activeCancer) &&
      ['Yes', 'No'].includes(form.anemia) &&
      ['Yes', 'No'].includes(form.bleedingHistory) &&
      sexComplete && maleHTNComplete && renalComplete &&
      Number.isFinite(age) && age >= 18;

    if (!complete) {
      return { score: null, status: 'Incomplete', complete: false, components: null };
    }

    // Baseline SBP >=140 defines uncontrolled hypertension in the male VTE-BLEED item.
    const hypertensionPositive = sex === 'male' && (
      hasValidSBP ? patientSBP >= 140 : form.uncontrolledHypertension === 'Yes'
    );
    // Use the explicitly documented renal dysfunction response (GFR <60 mL/min).
    // Do not substitute Cockcroft-Gault CrCl for GFR without a validated rule.
    const renalPositive = form.renalDysfunction === 'Yes';

    const components = {
      activeCancer: form.activeCancer === 'Yes' ? 2 : 0,
      maleWithUncontrolledHypertension: hypertensionPositive ? 1 : 0,
      anemia: form.anemia === 'Yes' ? 1.5 : 0,
      historyOfBleeding: form.bleedingHistory === 'Yes' ? 1.5 : 0,
      age60OrOlder: age >= 60 ? 1.5 : 0,
      renalDysfunction: renalPositive ? 1.5 : 0
    };
    const score = Object.values(components).reduce((sum, value) => sum + value, 0);
    return {
      score: Number(score.toFixed(1)),
      status: score >= 2 ? 'High' : 'Low',
      complete: true,
      components,
      thresholds: { hypertensionSBP: '≥140 mmHg (male only)', renalFunction: 'GFR <60 mL/min', anemia: 'Hb <13 g/dL male or <12 g/dL female' }
    };
  }, [form, age, sex, patientSBP]);

  // ===================================================
  // sPESI SCORE
  // PE ONLY
  // ===================================================

  const spesi = useMemo(() => {
    const complete =
      ['Yes', 'No'].includes(form.activeCancer) &&
      ['Yes', 'No'].includes(form.chronicCardiopulmonary) &&
      Number.isFinite(age) && age >= 18 && age <= 120 &&
      Number.isFinite(patientSBP) && patientSBP > 0 &&
      Number.isFinite(patientHeartRate) && patientHeartRate > 0 &&
      Number.isFinite(oxygen) && oxygen >= 0 && oxygen <= 100;

    if (!complete) return { score: null, status: 'Incomplete', complete: false, components: null };

    const components = {
      ageOver80: age > 80 ? 1 : 0,
      cancer: form.activeCancer === 'Yes' ? 1 : 0,
      chronicHeartFailureOrLungDisease: form.chronicCardiopulmonary === 'Yes' ? 1 : 0,
      heartRateAtLeast110: patientHeartRate >= 110 ? 1 : 0,
      systolicBPBelow100: patientSBP < 100 ? 1 : 0,
      oxygenSaturationBelow90: oxygen < 90 ? 1 : 0
    };
    const score = Object.values(components).reduce((sum, value) => sum + value, 0);
    return {
      score,
      status: score === 0 ? 'Low' : 'High',
      complete: true,
      components,
      interpretation: score === 0 ? 'Low sPESI risk category (0 points).' : 'Elevated sPESI risk category (≥1 point).'
    };
  }, [form.activeCancer, form.chronicCardiopulmonary, age, patientSBP, patientHeartRate, oxygen]);

  // ===================================================
  // HESTIA ASSESSMENT
  // PE ONLY
  // ===================================================

  const hestia = useMemo(() => {

    const fields = [
      'hestiaInstability',
      'hestiaThrombolysis',
      'hestiaBleeding',
      'hestiaOxygen',
      'hestiaRecurrentPE',
      'hestiaPain',
      'hestiaSocial',
      'hestiaRenal',
      'hestiaLiver',
      'hestiaPregnancy',
      'hestiaHIT'
    ];

    const complete = fields.every(
      field => ['Yes', 'No'].includes(form[field])
    );

    const positive = fields.some(
      field => form[field] === 'Yes'
    );

    if (!complete) {
      return {
        complete: false,
        status: 'Incomplete',
        positive
      };
    }

    return {
      complete: true,
      positive,
      status: positive
        ? 'Positive – Hospital assessment'
        : 'Negative – Outpatient assessment may be considered'
    };

  }, [form]);

  // ===================================================
  // LVT ASSESSMENT
  // NO NUMERICAL SCORE
  // ===================================================

  const lvtAssessment = useMemo(() => {
    const lvef = form.lvef === '' ? NaN : Number(form.lvef);
    const validLVEF = Number.isFinite(lvef) && lvef >= 0 && lvef <= 100;
    const today = getLocalDateString();
    const validImagingDate = Boolean(form.imagingDate) && form.imagingDate <= today;
    const followUpAnswered = ['Yes', 'No'].includes(form.followUpImaging);
    const validFollowUpDate = form.followUpImaging !== 'Yes' ||
      (Boolean(form.followUpImagingDate) && form.followUpImagingDate >= today);

    const complete = Boolean(
      form.imagingMethod && validImagingDate && validLVEF &&
      ['Apical', 'Mural', 'Other'].includes(form.thrombusLocation) &&
      ['Laminated', 'Protruding', 'Mobile'].includes(form.thrombusMorphology) &&
      ['Yes', 'No'].includes(form.previousEmbolism) &&
      followUpAnswered && validFollowUpDate
    );

    const flags = [];
    if (form.thrombusMorphology === 'Mobile') flags.push('Mobile morphology documented');
    if (form.thrombusMorphology === 'Protruding') flags.push('Protruding morphology documented');
    if (form.previousEmbolism === 'Yes') flags.push('Previous systemic embolism documented');
    if (validLVEF && lvef <= 35) flags.push('Reduced LVEF (≤35%) documented');
    if (form.thrombusLocation === 'Unknown') flags.push('Thrombus location is not characterized');
    if (form.followUpImaging === 'No') flags.push('No follow-up imaging plan documented');
    if (form.followUpImaging === 'Yes' && form.followUpImagingDate && form.followUpImagingDate >= today) {
      flags.push(`Follow-up imaging planned for ${form.followUpImagingDate}`);
    }

    const warnings = [];
    if (form.thrombusMorphology === 'Mobile' || form.thrombusMorphology === 'Protruding') {
      warnings.push('Mobile or protruding thrombus morphology: prompt specialist cardiovascular review and assessment of embolic risk are important.');
    }
    if (form.previousEmbolism === 'Yes') {
      warnings.push('Previous systemic embolism: include this history in specialist treatment and follow-up planning.');
    }
    if (validLVEF && lvef <= 35) {
      warnings.push('Reduced LVEF (≤35%): document ventricular function and underlying cardiac disease; this is not an LVT score.');
    }
    if (!form.imagingDate) {
      warnings.push('Imaging date is missing; confirm that the imaging reflects the current thrombus status.');
    } else if (form.imagingDate > today) {
      warnings.push('Imaging date is in the future; verify the date before completing the LVT assessment.');
    }
    if (form.followUpImaging === 'No') {
      warnings.push('No follow-up imaging is currently planned; document the clinician-directed reassessment plan.');
    }
    if (form.followUpImaging === 'Yes' && !form.followUpImagingDate) {
      warnings.push('Follow-up imaging is marked Yes, but the planned date has not been entered.');
    } else if (form.followUpImaging === 'Yes' && form.followUpImagingDate < today) {
      warnings.push('The planned follow-up imaging date is in the past; update or verify the plan.');
    }

    return {
      complete,
      numericalScore: null,
      status: complete ? (warnings.length ? 'Specialist review indicated' : 'Clinical review required') : 'Incomplete',
      imaging: {
        modality: form.imagingMethod,
        date: form.imagingDate,
        location: form.thrombusLocation,
        morphology: form.thrombusMorphology,
        lvef: validLVEF ? lvef : null,
        previousSystemicEmbolism: form.previousEmbolism,
        followUpImagingPlanned: form.followUpImaging,
        followUpImagingDate: form.followUpImagingDate || null
      },
      flags,
      warnings
    };
  }, [form]);

  // SAFETY WARNINGS
  // ===================================================

  const safetyWarnings = useMemo(() => {

    const warnings = [];
    const safetyFields = [
      ['mechanicalValve', 'Mechanical heart valve'],
      ['rheumaticMitralStenosis', 'Moderate-to-severe rheumatic mitral stenosis'],
      ['activeMajorBleeding', 'Active major bleeding'],
      ['pregnancy', 'Pregnancy'],
      ['antiphospholipidSyndrome', 'Antiphospholipid syndrome']
    ];
    const unresolvedSafetyChecks = safetyFields
      .filter(([field]) => !['Yes', 'No'].includes(form[field]))
      .map(([, label]) => label);

    if (unresolvedSafetyChecks.length > 0) {
      warnings.push(`Safety screening incomplete: ${unresolvedSafetyChecks.join(', ')}. These unknowns must not be interpreted as absent.`);
    }

    if (form.mechanicalValve === 'Yes') {
      warnings.push(
        'Mechanical heart valve: DOAC therapy is not an appropriate substitute for vitamin K antagonist therapy.'
      );
    }

    if (form.rheumaticMitralStenosis === 'Yes') {
      warnings.push(
        'Moderate-to-severe rheumatic mitral stenosis: a vitamin K antagonist is generally preferred over a DOAC for AF.'
      );
    }

    if (form.activeMajorBleeding === 'Yes') {
      warnings.push(
        'Active major bleeding: urgent clinical assessment is required before anticoagulation.'
      );
    }

    if (form.pregnancy === 'Yes') {
      warnings.push(
        'Pregnancy: DOACs are generally avoided; specialist anticoagulation assessment is required.'
      );
    }

    if (form.antiphospholipidSyndrome === 'Yes') {
      warnings.push(
        'Antiphospholipid syndrome: particularly triple-positive APS requires specialist review; DOACs may be unsuitable.'
      );
    }

    if (
      form.indication === 'PE' &&
      Number.isFinite(patientSBP) &&
      patientSBP > 0 &&
      patientSBP < 90
    ) {
      warnings.push(
        'Severe hypotension: possible haemodynamic instability. Immediate emergency assessment is required; do not rely on sPESI alone.'
      );
    }

    if (
      form.indication === 'PE' &&
      spesi.complete &&
      spesi.score >= 1
    ) {
      warnings.push(
        'Elevated sPESI: higher short-term risk. Assess hospital monitoring and further PE risk stratification.'
      );
    }

    if (
      form.indication === 'PE' &&
      hestia.complete &&
      hestia.positive
    ) {
      warnings.push(
        'Positive Hestia assessment: outpatient management criteria are not met.'
      );
    }

    if (
      form.indication === 'NVAF' &&
      hasbled.complete &&
      hasbled.score >= 3
    ) {
      warnings.push(
        'HAS-BLED ≥3: increased bleeding risk. Identify and address modifiable factors; this score alone is not a reason to withhold anticoagulation.'
      );
    }

    if (
      form.indication === 'NVAF' &&
      cha2ds2vasc.complete &&
      cha2ds2vasc.status === 'Recommended'
    ) {
      // Stroke prevention assessment is available in the score panel.
    }

    if (
      form.indication === 'LVT' &&
      lvtAssessment.warnings.length > 0
    ) {
      warnings.push(...lvtAssessment.warnings);
    }

    return { warnings, unresolvedSafetyChecks };

  }, [
    form,
    patientSBP,
    spesi,
    hestia,
    hasbled,
    cha2ds2vasc,
    lvtAssessment
  ]);

  // ===================================================
  // FORM VALIDATION
  // ===================================================

  const handleNext = () => {

    if (!form.indication || !form.treatmentStatus) {
      setError('Please select an indication and treatment status.');
      return;
    }

    if (!form.diagnosisDate) {
      setError('Please enter the date of diagnosis.');
      return;
    }

    if (
      form.diagnosisDate >
      getLocalDateString()
    ) {
      setError('Diagnosis date cannot be in the future.');
      return;
    }

    if (
      form.treatmentStatus !== 'Newly diagnosed' &&
      form.currentAnticoagulant === 'None'
    ) {
      setError('Please select the current anticoagulant.');
      return;
    }

    if (
      form.treatmentStatus === 'Switching anticoagulant' &&
      !form.switchingReason
    ) {
      setError('Please select a reason for switching.');
      return;
    }

    if (
      form.indication === 'PE' &&
      form.oxygenSaturation !== '' &&
      (oxygen < 0 || oxygen > 100)
    ) {
      setError('Enter a valid oxygen saturation between 0 and 100%.');
      return;
    }

    if (form.indication === 'LVT') {
      if (form.lvef === '' || !Number.isFinite(Number(form.lvef)) || Number(form.lvef) < 0 || Number(form.lvef) > 100) {
        setError('Enter a valid LVEF between 0 and 100% for the LVT assessment.');
        return;
      }
      if (
        !form.imagingDate ||
        form.imagingDate > getLocalDateString() ||
        !['Apical', 'Mural', 'Other'].includes(form.thrombusLocation) ||
        !['Laminated', 'Protruding', 'Mobile'].includes(form.thrombusMorphology) ||
        !['Yes', 'No'].includes(form.previousEmbolism) ||
        !['Yes', 'No'].includes(form.followUpImaging)
      ) {
        setError('Complete the LVT imaging date (not in the future), valid thrombus location, morphology, embolism history and follow-up imaging status.');
        return;
      }
      if (form.followUpImaging === 'Yes' &&
          (!form.followUpImagingDate || form.followUpImagingDate < getLocalDateString())) {
        setError('Enter a valid follow-up imaging date (today or a future date).');
        return;
      }
    }

    if (typeof onNext !== 'function') {
      setError('The next-step connection is unavailable. Please refresh and try again.');
      return;
    }

    onNext({
      ...form,
      assessmentInputs: {
        age,
        sex,
        systolicBloodPressure: Number.isFinite(patientSBP) ? patientSBP : null,
        heartRate: Number.isFinite(patientHeartRate) ? patientHeartRate : null,
        cockcroftGaultCrCl: Number.isFinite(patientCrCl) ? patientCrCl : null,
        oxygenSaturation: Number.isFinite(oxygen) ? oxygen : null
      },
      assessments: {
        cha2ds2vasc: form.indication === 'NVAF'
          ? cha2ds2vasc
          : null,
        hasbled: form.indication === 'NVAF'
          ? hasbled
          : null,
        vteBleed: ['DVT', 'PE'].includes(form.indication)
          ? vteBleed
          : null,
        spesi: form.indication === 'PE'
          ? spesi
          : null,
        hestia: form.indication === 'PE'
          ? hestia
          : null,
        lvt: form.indication === 'LVT'
          ? lvtAssessment
          : null
      },
      safetyWarnings: safetyWarnings.warnings,
      unresolvedSafetyChecks: safetyWarnings.unresolvedSafetyChecks,
      assessmentCompleteness: {
        cha2ds2vasc: form.indication === 'NVAF' ? cha2ds2vasc.complete : null,
        hasbled: form.indication === 'NVAF' ? hasbled.complete : null,
        vteBleed: ['DVT', 'PE'].includes(form.indication) ? vteBleed.complete : null,
        spesi: form.indication === 'PE' ? spesi.complete : null,
        hestia: form.indication === 'PE' ? hestia.complete : null,
        lvt: form.indication === 'LVT' ? lvtAssessment.complete : null
      }
    });
  };

  const handleSaveDraft = () => {
    onDraftChange?.(form);
  };

  // ===================================================
  // COMMON OPTIONS
  // ===================================================

  const treatmentOptions = [
    { value: 'Newly diagnosed', label: 'Newly diagnosed / Starting anticoagulation' },
    { value: 'Already on NOAC', label: 'Already receiving a NOAC' },
    { value: 'Switching anticoagulant', label: 'Switching from another anticoagulant' }
  ];

  const anticoagulantOptions = [
    { value: 'None', label: 'None' },
    { value: 'Apixaban', label: 'Apixaban' },
    { value: 'Rivaroxaban', label: 'Rivaroxaban' },
    { value: 'Dabigatran', label: 'Dabigatran' },
    { value: 'Edoxaban', label: 'Edoxaban' },
    { value: 'Warfarin', label: 'Warfarin' },
    { value: 'Heparin', label: 'Unfractionated Heparin' },
    { value: 'LMWH', label: 'Low Molecular Weight Heparin' }
  ];

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="clinical-workspace">

      {/* =============================================
          HEADER AND PROGRESS
      ============================================= */}

      <div className="ci-page-header">

        <div>
          <span className="ci-eyebrow">
            PATIENT REGISTRATION · STEP 2 OF 5
          </span>

          <h1>Clinical Information</h1>

          <p>
            Select the indication to display the relevant
            clinical assessment and risk scores.
          </p>
        </div>

        <div className="ci-progress">

          {['Patient', 'Clinical', 'Labs', 'Meds', 'Review'].map(
            (step, index) => (
              <div className="ci-progress-item" key={step}>
                <span className={index < 2 ? 'completed' : index === 2 ? 'current' : ''}>
                  {index === 0 ? '✓' : index + 1}
                </span>
                <small>{step}</small>
              </div>
            )
          )}

        </div>

      </div>

      <div className="ci-layout">

        {/* =============================================
            MAIN FORM
        ============================================= */}

        <main className="ci-main">

          {/* INDICATION SELECTION */}

          <section className="ci-card">

            <SectionHeading
              title="Primary Indication for NOAC"
              description="Choose the patient's primary treatment indication."
            />

            <div className="ci-indication-grid">

              {indicationOptions.map(option => (

                <button
                  type="button"
                  key={option.value}
                  className={`ci-indication ${
                    form.indication === option.value
                      ? 'selected'
                      : ''
                  }`}
                  onClick={() => updateIndication(option.value)}
                  aria-pressed={form.indication === option.value}
                >

                  <span className="ci-indication-icon">
                    {option.icon}
                  </span>

                  <strong>{option.title}</strong>

                  <small>{option.subtitle}</small>

                  <span className="ci-radio">
                    {form.indication === option.value ? '●' : '○'}
                  </span>

                </button>

              ))}

            </div>

          </section>

          {/* GENERAL CLINICAL INFORMATION */}

          <section className="ci-card">

            <SectionHeading
              title="Treatment Information"
              description="Details required for the anticoagulation pathway."
            />

            <div className="ci-form-grid">

              <SelectField
                label="Treatment Status"
                name="treatmentStatus"
                value={form.treatmentStatus}
                onChange={update}
                required
                options={treatmentOptions}
              />

              <DateField
                label="Date of Diagnosis"
                name="diagnosisDate"
                value={form.diagnosisDate}
                onChange={update}
                required
              />

              {form.treatmentStatus !== 'Newly diagnosed' && (

                <SelectField
                  label="Current Anticoagulant"
                  name="currentAnticoagulant"
                  value={form.currentAnticoagulant}
                  onChange={update}
                  options={anticoagulantOptions}
                  required
                />

              )}

              {form.treatmentStatus === 'Switching anticoagulant' && (

                <SelectField
                  label="Reason for Switching"
                  name="switchingReason"
                  value={form.switchingReason}
                  onChange={update}
                  required
                  options={[
                    { value: '', label: 'Select reason' },
                    { value: 'Ineffective therapy', label: 'Ineffective therapy' },
                    { value: 'Adverse effect', label: 'Adverse effect' },
                    { value: 'Renal function change', label: 'Change in renal function' },
                    { value: 'Cost or availability', label: 'Cost or availability' },
                    { value: 'Other', label: 'Other' }
                  ]}
                />

              )}

            </div>

            {form.indication === 'NVAF' && (

              <div className="ci-subsection">

                <SectionHeading
                  title="Atrial Fibrillation Type"
                  description="Select the documented AF pattern."
                />

                <div className="ci-form-grid">

                  <SelectField
                    label="AF Type"
                    name="afType"
                    value={form.afType}
                    onChange={update}
                    required
                    options={[
                      { value: 'Paroxysmal', label: 'Paroxysmal' },
                      { value: 'Persistent', label: 'Persistent' },
                      { value: 'Permanent', label: 'Permanent' }
                    ]}
                  />

                </div>

              </div>

            )}

            {(form.indication === 'DVT' || form.indication === 'PE') && (

              <div className="ci-subsection">

                <SectionHeading
                  title="Venous Thromboembolism Details"
                  description="Identify the VTE presentation and provoking factors."
                />

                <div className="ci-form-grid">

                  {form.indication === 'DVT' && (

                    <SelectField
                      label="DVT Location"
                      name="vteType"
                      value={form.vteType}
                      onChange={update}
                      options={[
                        { value: 'Proximal DVT', label: 'Proximal DVT' },
                        { value: 'Distal DVT', label: 'Distal DVT' },
                        { value: 'Upper extremity DVT', label: 'Upper extremity DVT' }
                      ]}
                    />

                  )}

                  <SelectField
                    label="Provoking Factor"
                    name="provokingFactor"
                    value={form.provokingFactor}
                    onChange={update}
                    options={[
                      { value: 'Unknown', label: 'Unknown / Not assessed' },
                      { value: 'Surgery', label: 'Recent surgery' },
                      { value: 'Trauma', label: 'Trauma' },
                      { value: 'Immobilization', label: 'Prolonged immobilization' },
                      { value: 'Estrogen', label: 'Estrogen exposure' },
                      { value: 'Pregnancy', label: 'Pregnancy / Postpartum' },
                      { value: 'Cancer', label: 'Active cancer' },
                      { value: 'Unprovoked', label: 'Unprovoked' },
                      { value: 'Other', label: 'Other' }
                    ]}
                  />

                  <YesNoField
                    label="Previous VTE"
                    name="previousVTE"
                    value={form.previousVTE}
                    onChange={update}
                  />

                </div>

              </div>

            )}

            {form.indication === 'LVT' && (

              <div className="ci-subsection">

                <SectionHeading
                  title="Underlying Cardiac Condition"
                  description="Record the clinical context of left ventricular thrombus."
                />

                <div className="ci-form-grid">

                  <SelectField
                    label="Underlying Cause"
                    name="lvtCause"
                    value={form.lvtCause}
                    onChange={update}
                    options={[
                      { value: 'Post-MI', label: 'Post myocardial infarction' },
                      { value: 'Cardiomyopathy', label: 'Cardiomyopathy' },
                      { value: 'Dilated cardiomyopathy', label: 'Dilated cardiomyopathy' },
                      { value: 'Other', label: 'Other' }
                    ]}
                  />

                  <NumberField
                    label="Left Ventricular Ejection Fraction"
                    name="lvef"
                    value={form.lvef}
                    onChange={update}
                    unit="%"
                    min="0"
                    max="100"
                    step="1"
                    placeholder="e.g. 30"
                  />

                </div>

              </div>

            )}

          </section>

          {/* =========================================
              NVAF ASSESSMENT
          ========================================= */}

          {form.indication === 'NVAF' && (

            <section className="ci-card">

              <SectionHeading
                title="CHA₂DS₂-VASc Assessment"
                description="Stroke and systemic embolism risk assessment for atrial fibrillation."
              />

              <div className="ci-assessment-grid">

                <YesNoField
                  label="Congestive Heart Failure / LV Dysfunction"
                  name="heartFailure"
                  value={form.heartFailure}
                  onChange={update}
                />

                <YesNoField
                  label="Hypertension"
                  name="hypertension"
                  value={form.hypertension}
                  onChange={update}
                />

                <YesNoField
                  label="Diabetes Mellitus"
                  name="diabetes"
                  value={form.diabetes}
                  onChange={update}
                />

                <YesNoField
                  label="Previous Stroke / TIA / Systemic Embolism"
                  name="strokeHistory"
                  value={form.strokeHistory}
                  onChange={update}
                />

                <YesNoField
                  label="Vascular Disease (MI / PAD / Aortic Plaque)"
                  name="vascularDisease"
                  value={form.vascularDisease}
                  onChange={update}
                />

              </div>

              <div className="ci-auto-info">
                Age and sex category are obtained automatically from Patient Details.
                Age 65–74 = 1 point; age ≥75 = 2 points; female sex category = 1 point.
              </div>

              <ScoreCard
                title="CHA₂DS₂-VASc"
                score={cha2ds2vasc.score}
                status={cha2ds2vasc.status}
                pending={!cha2ds2vasc.complete}
                description={
                  !cha2ds2vasc.complete
                    ? 'Complete all stroke risk factors.'
                    : cha2ds2vasc.status === 'Recommended'
                      ? 'Anticoagulation is generally recommended based on this score.'
                      : cha2ds2vasc.status === 'Consider'
                        ? 'Anticoagulation may be reasonable after individual assessment.'
                        : 'Low score. Review the complete clinical context.'
                }
              />

              <div className="ci-divider"></div>

              <SectionHeading
                title="HAS-BLED Assessment"
                description="Identifies potentially modifiable bleeding risk factors."
              />

              <div className="ci-assessment-grid">

                {!Number.isFinite(patientSBP) && (
                  <YesNoField
                    label="Uncontrolled Hypertension (SBP >160 mmHg)"
                    name="hasbledHypertension"
                    value={form.hasbledHypertension}
                    onChange={update}
                    help="Enter the documented systolic blood pressure in Patient Details when available; otherwise answer from the clinical record."
                  />
                )}

                <YesNoField
                  label="Abnormal Renal Function (HAS-BLED definition)"
                  name="hasbledRenal"
                  value={form.hasbledRenal}
                  onChange={update}
                  help="Yes if dialysis, renal transplant, or serum creatinine ≥200 µmol/L (2.26 mg/dL). Verify against the chosen validated HAS-BLED definition."
                />

                <YesNoField
                  label="Abnormal Liver Function (HAS-BLED definition)"
                  name="hasbledLiver"
                  value={form.hasbledLiver}
                  onChange={update}
                  help="Yes for chronic hepatic disease or qualifying biochemical abnormality (bilirubin >2× ULN with AST/ALT/ALP >3× ULN). Verify source criteria."
                />

                <YesNoField
                  label="Previous Stroke"
                  name="hasbledStroke"
                  value={form.hasbledStroke}
                  onChange={update}
                />

                <YesNoField
                  label="Previous Major Bleeding / Predisposition"
                  name="hasbledBleeding"
                  value={form.hasbledBleeding}
                  onChange={update}
                />

                <YesNoField
                  label="Antiplatelet / NSAID Use"
                  name="hasbledDrugs"
                  value={form.hasbledDrugs}
                  onChange={update}
                  help="Includes concomitant antiplatelet agents or NSAIDs."
                />

                <YesNoField
                  label="Alcohol Excess (≥8 units/week)"
                  name="hasbledAlcohol"
                  value={form.hasbledAlcohol}
                  onChange={update}
                  help="Assess alcohol intake against the HAS-BLED definition used by your institution."
                />

                {form.currentAnticoagulant === 'Warfarin' && (

                  <YesNoField
                    label="Labile INR (poor time in therapeutic range)"
                    name="hasbledLabileINR"
                    value={form.hasbledLabileINR}
                    onChange={update}
                    help="Yes when INR control is poor (commonly time in therapeutic range <60%). Confirm using the applicable validated definition."
                  />

                )}

              </div>

              <div className="ci-auto-info">
                Age &gt;65 years contributes 1 point. When a valid SBP is entered in Patient Details, &gt;160 mmHg is used for the hypertension item. Renal and liver dysfunction must meet the displayed HAS-BLED definitions. Labile INR is relevant to VKA users with poor INR control; it is not a DOAC monitoring measure.
              </div>

              <ScoreCard
                title="HAS-BLED"
                score={hasbled.score}
                status={hasbled.status}
                pending={!hasbled.complete}
                description={
                  !hasbled.complete
                    ? 'Answer Yes or No for every applicable factor. Unknown answers keep the score incomplete.'
                    : hasbled.score >= 3
                      ? 'High bleeding risk (≥3). Identify and correct modifiable factors; do not use this score alone to withhold anticoagulation.'
                      : hasbled.score >= 1
                        ? 'Score 1–2: review bleeding risk factors and clinical context.'
                        : 'Score 0: no HAS-BLED factors identified in the entered data.'
                }
              />

              <div className="ci-clinical-note">
                HAS-BLED is a risk-identification tool, not an automatic
                contraindication to anticoagulation or a NOAC dose calculator.
              </div>

            </section>

          )}

          {/* =========================================
              DVT / PE VTE-BLEED ASSESSMENT
          ========================================= */}

          {(form.indication === 'DVT' || form.indication === 'PE') && (

            <section className="ci-card">

              <SectionHeading
                title="VTE-BLEED Assessment"
                description="Bleeding risk assessment during anticoagulation for venous thromboembolism."
              />

              <div className="ci-assessment-grid">

                <YesNoField
                  label="Active Cancer"
                  name="activeCancer"
                  value={form.activeCancer}
                  onChange={update}
                />

                <YesNoField
                  label="Uncontrolled Hypertension"
                  name="uncontrolledHypertension"
                  value={form.uncontrolledHypertension}
                  onChange={update}
                  help="Male patients only; SBP ≥140 mmHg at baseline. If SBP is entered in Patient Details, it is calculated automatically."
                />

                <YesNoField
                  label="Anaemia"
                  name="anemia"
                  value={form.anemia}
                  onChange={update}
                  help="Hb &lt;13 g/dL in men or &lt;12 g/dL in women. Confirm using laboratory results."
                />

                <YesNoField
                  label="History of Bleeding"
                  name="bleedingHistory"
                  value={form.bleedingHistory}
                  onChange={update}
                />

                <YesNoField
                  label="Renal Dysfunction (GFR &lt;60 mL/min)"
                  name="renalDysfunction"
                  value={form.renalDysfunction}
                  onChange={update}
                  help="Use documented GFR/eGFR &lt;60 mL/min. Do not substitute Cockcroft–Gault CrCl automatically."
                />

              </div>

              <div className="ci-auto-info">
                Age ≥60 years contributes 1.5 points automatically. Male SBP ≥140 mmHg contributes 1 point. Documented GFR &lt;60 mL/min contributes 1.5 points. Anaemia: Hb &lt;13 g/dL (male) or &lt;12 g/dL (female).
              </div>

              <ScoreCard
                title="VTE-BLEED"
                score={vteBleed.score}
                status={vteBleed.status}
                pending={!vteBleed.complete}
                description={
                  !vteBleed.complete
                    ? 'Complete age, sex, active cancer, male baseline hypertension (when applicable), anaemia, bleeding history and renal dysfunction. Unknown or missing values are not treated as No.'
                    : vteBleed.score >= 2
                      ? 'High bleeding risk (score ≥2). Review bleeding risk and modifiable factors.'
                      : 'Low bleeding risk (score <2). Continue clinical monitoring.'
                }
              />

              <div className="ci-clinical-note">
                VTE-BLEED is designed for bleeding risk assessment during
                anticoagulation for VTE. It is not a recurrence score and
                does not determine the initial NOAC dose.
              </div>

            </section>

          )}

          {/* =========================================
              PE - sPESI AND HESTIA
          ========================================= */}

          {form.indication === 'PE' && (

            <section className="ci-card">

              <SectionHeading
                title="Pulmonary Embolism Severity Assessment"
                description="sPESI estimates short-term mortality risk in acute PE."
              />

              <div className="ci-assessment-grid">

                <YesNoField
                  label="History of Cancer"
                  name="activeCancer"
                  value={form.activeCancer}
                  onChange={update}
                />

                <YesNoField
                  label="Chronic Cardiopulmonary Disease"
                  name="chronicCardiopulmonary"
                  value={form.chronicCardiopulmonary}
                  onChange={update}
                />

                <NumberField
                  label="Oxygen Saturation"
                  name="oxygenSaturation"
                  value={form.oxygenSaturation}
                  onChange={update}
                  unit="%"
                  min="0"
                  max="100"
                  placeholder="e.g. 96"
                />

              </div>

              <div className="ci-auto-info">
                Age, heart rate and systolic blood pressure are taken from
                Patient Details. Ensure they represent measurements at PE presentation.
              </div>

              <ScoreCard
                title="Simplified PESI (sPESI)"
                score={spesi.score}
                status={spesi.status}
                pending={!spesi.complete}
                description={
                  !spesi.complete
                    ? 'Complete cancer history, cardiopulmonary history and presentation vitals.'
                    : spesi.score === 0
                      ? 'Low-risk sPESI. Outpatient management still requires additional clinical assessment.'
                      : 'Elevated risk. Hospital assessment and further PE risk stratification are needed.'
                }
              />

              <div className="ci-divider"></div>

              <SectionHeading
                title="Hestia Criteria"
                description="Clinical checklist for assessing outpatient PE management suitability."
              />

              <div className="ci-assessment-grid">

                <YesNoField
                  label="Haemodynamic instability?"
                  name="hestiaInstability"
                  value={form.hestiaInstability}
                  onChange={update}
                />

                <YesNoField
                  label="Thrombolysis or embolectomy required?"
                  name="hestiaThrombolysis"
                  value={form.hestiaThrombolysis}
                  onChange={update}
                />

                <YesNoField
                  label="Active bleeding or high bleeding risk?"
                  name="hestiaBleeding"
                  value={form.hestiaBleeding}
                  onChange={update}
                />

                <YesNoField
                  label="Oxygen required for more than 24 hours to maintain saturation >90%?"
                  name="hestiaOxygen"
                  value={form.hestiaOxygen}
                  onChange={update}
                />

                <YesNoField
                  label="PE occurring despite anticoagulant therapy?"
                  name="hestiaRecurrentPE"
                  value={form.hestiaRecurrentPE}
                  onChange={update}
                />

                <YesNoField
                  label="Severe pain requiring IV analgesia for more than 24 hours?"
                  name="hestiaPain"
                  value={form.hestiaPain}
                  onChange={update}
                />

                <YesNoField
                  label="Medical or social reason for hospital admission?"
                  name="hestiaSocial"
                  value={form.hestiaSocial}
                  onChange={update}
                />

                <YesNoField
                  label="Creatinine clearance <30 mL/min?"
                  name="hestiaRenal"
                  value={form.hestiaRenal}
                  onChange={update}
                />

                <YesNoField
                  label="Severe liver impairment?"
                  name="hestiaLiver"
                  value={form.hestiaLiver}
                  onChange={update}
                />

                <YesNoField
                  label="Pregnancy?"
                  name="hestiaPregnancy"
                  value={form.hestiaPregnancy}
                  onChange={update}
                />

                <YesNoField
                  label="History of heparin-induced thrombocytopenia?"
                  name="hestiaHIT"
                  value={form.hestiaHIT}
                  onChange={update}
                />

              </div>

              <div className={`ci-hestia-result ${
                !hestia.complete
                  ? 'pending'
                  : hestia.positive
                    ? 'danger'
                    : 'success'
              }`}>

                <strong>
                  Hestia: {!hestia.complete
                    ? 'Assessment incomplete'
                    : hestia.positive
                      ? 'Positive'
                      : 'Negative'
                  }
                </strong>

                <p>
                  {!hestia.complete
                    ? 'Complete all criteria before interpreting outpatient suitability.'
                    : hestia.positive
                      ? 'At least one exclusion criterion is present. Outpatient management is not supported by this checklist.'
                      : 'All criteria are negative. Outpatient management may be considered after full clinical assessment.'
                  }
                </p>

              </div>

            </section>

          )}

          {/* =========================================
              LVT IMAGING ASSESSMENT
          ========================================= */}

          {form.indication === 'LVT' && (

            <section className="ci-card">

              <SectionHeading
                title="LVT Imaging & Clinical Assessment"
                description="Structured assessment of thrombus morphology and cardiac function."
              />

              <div className="ci-form-grid">

                <SelectField
                  label="Imaging Modality"
                  name="imagingMethod"
                  value={form.imagingMethod}
                  onChange={update}
                  options={[
                    { value: 'Echocardiography', label: 'Echocardiography' },
                    { value: 'Cardiac MRI', label: 'Cardiac MRI' },
                    { value: 'Cardiac CT', label: 'Cardiac CT' }
                  ]}
                />

                <DateField
                  label="Imaging Date"
                  name="imagingDate"
                  value={form.imagingDate}
                  onChange={update}
                />

                <NumberField
                  label="LVEF"
                  name="lvef"
                  value={form.lvef}
                  onChange={update}
                  unit="%"
                  min="0"
                  max="100"
                  placeholder="e.g. 30"
                />

                <SelectField
                  label="Thrombus Location"
                  name="thrombusLocation"
                  value={form.thrombusLocation}
                  onChange={update}
                  options={[
                    { value: 'Apical', label: 'Apical' },
                    { value: 'Mural', label: 'Mural' },
                    { value: 'Other', label: 'Other' },
                    { value: 'Unknown', label: 'Unknown' }
                  ]}
                />

                <SelectField
                  label="Thrombus Morphology"
                  name="thrombusMorphology"
                  value={form.thrombusMorphology}
                  onChange={update}
                  required
                  options={[
                    { value: 'Unknown', label: 'Select morphology' },
                    { value: 'Laminated', label: 'Laminated / Mural' },
                    { value: 'Protruding', label: 'Protruding' },
                    { value: 'Mobile', label: 'Mobile' }
                  ]}
                />

                <YesNoField
                  label="Previous Systemic Embolism"
                  name="previousEmbolism"
                  value={form.previousEmbolism}
                  onChange={update}
                />

                <YesNoField
                  label="Follow-up Imaging Planned?"
                  name="followUpImaging"
                  value={form.followUpImaging}
                  onChange={(name, value) => {
                    setForm(prev => ({
                      ...prev,
                      followUpImaging: value,
                      followUpImagingDate: value === 'Yes' ? prev.followUpImagingDate : ''
                    }));
                    setError('');
                  }}
                />

                {form.followUpImaging === 'Yes' && (
                  <DateField
                    label="Planned Follow-up Imaging Date"
                    name="followUpImagingDate"
                    value={form.followUpImagingDate}
                    onChange={update}
                    allowFuture
                  />
                )}

              </div>

              <div className="ci-lvt-notice">

                <strong>No validated LVT-specific numerical risk score</strong>

                <p>
                  This is a structured imaging and clinical record, not a validated risk score.
                  Review thrombus location, morphology, LVEF, prior systemic embolism,
                  imaging date and follow-up plan together. Do not apply CHA₂DS₂-VASc,
                  HAS-BLED, VTE-BLEED or sPESI as an LVT score.
                </p>
                <p><strong>Assessment completeness:</strong> {lvtAssessment.complete ? 'Required imaging and clinical fields recorded.' : 'Incomplete — enter imaging date, valid LVEF, morphology, previous embolism and follow-up status. If follow-up is planned, enter its date.'}</p>
                {lvtAssessment.flags.length > 0 && (
                  <ul>{lvtAssessment.flags.map((flag, index) => <li key={index}>{flag}</li>)}</ul>
                )}

              </div>

              {lvtAssessment.warnings.map((warning, index) => (

                <div className="ci-warning" key={index}>
                  ⚠ {warning}
                </div>

              ))}

            </section>

          )}

          {/* =========================================
              COMMON SAFETY SCREEN
          ========================================= */}

          <section className="ci-card">

            <SectionHeading
              title="Important Anticoagulation Safety Checks"
              description="Screen for clinical conditions that may affect NOAC suitability."
            />

            <div className="ci-assessment-grid">

              <YesNoField
                label="Mechanical Heart Valve"
                name="mechanicalValve"
                value={form.mechanicalValve}
                onChange={update}
              />

              <YesNoField
                label="Moderate-to-Severe Rheumatic Mitral Stenosis"
                name="rheumaticMitralStenosis"
                value={form.rheumaticMitralStenosis}
                onChange={update}
              />

              <YesNoField
                label="Active Major Bleeding"
                name="activeMajorBleeding"
                value={form.activeMajorBleeding}
                onChange={update}
              />

              <YesNoField
                label="Pregnancy"
                name="pregnancy"
                value={form.pregnancy}
                onChange={update}
              />

              <YesNoField
                label="Antiphospholipid Syndrome"
                name="antiphospholipidSyndrome"
                value={form.antiphospholipidSyndrome}
                onChange={update}
              />

            </div>

            {safetyWarnings.warnings.length > 0 && (

              <div className="ci-warning-list">

                <strong>Clinical warnings ({safetyWarnings.warnings.length})</strong>

                {safetyWarnings.warnings.map((warning, index) => (

                  <div className="ci-warning" key={index}>
                    <span>⚠</span>
                    {warning}
                  </div>

                ))}

              </div>

            )}

          </section>

          {/* VALIDATION */}

          {error && (

            <div className="ci-error" role="alert">
              ⚠ {error}
            </div>

          )}

          {/* BOTTOM BUTTONS */}

          <div className="ci-actions">

            <button
              type="button"
              className="ci-back-button"
              onClick={onBack}
            >
              ← Back
            </button>

            <button
              type="button"
              className="ci-draft-button"
              onClick={handleSaveDraft}
            >
              Save Draft
            </button>

            <button
              type="button"
              className="ci-next-button"
              onClick={handleNext}
            >
              Next: Labs & Vitals →
            </button>

          </div>

        </main>

        {/* =============================================
            RIGHT SUMMARY PANEL
        ============================================= */}

        <aside className="ci-sidebar">

          <section className="ci-card ci-summary">

            <SectionHeading title="Patient Summary" />

            <div className="ci-summary-content">

              <div>
                <span>Patient ID</span>
                <strong>{patientData.patientId || '--'}</strong>
              </div>

              <div>
                <span>Age</span>
                <strong>{patientData.age ?? '--'} years</strong>
              </div>

              <div>
                <span>Sex</span>
                <strong>{sex === 'female' ? 'Female' : sex === 'male' ? 'Male' : 'Not recorded'}</strong>
              </div>

              <div>
                <span>CrCl</span>
                <strong>
                  {patientData.crcl || '--'} mL/min
                </strong>
              </div>

              <div>
                <span>Indication</span>
                <strong>{form.indication}</strong>
              </div>

              <div>
                <span>Treatment</span>
                <strong>{form.treatmentStatus}</strong>
              </div>

            </div>

          </section>

          <section className="ci-card ci-score-summary">

            <SectionHeading title="Assessment Summary" />

            <div className="ci-mini-score-list">

              {form.indication === 'NVAF' && (

                <>
                  <div>
                    <span>CHA₂DS₂-VASc</span>
                    <strong>{cha2ds2vasc.score ?? '--'}</strong>
                  </div>

                  <div>
                    <span>HAS-BLED</span>
                    <strong>{hasbled.score ?? '--'}</strong>
                  </div>
                </>

              )}

              {(form.indication === 'DVT' || form.indication === 'PE') && (

                <div>
                  <span>VTE-BLEED</span>
                  <strong>{vteBleed.score == null ? '--' : `${vteBleed.score} (${vteBleed.status})`}</strong>
                </div>

              )}

              {form.indication === 'PE' && (

                <>
                  <div>
                    <span>sPESI</span>
                    <strong>{spesi.score == null ? '--' : `${spesi.score} (${spesi.status})`}</strong>
                  </div>

                  <div>
                    <span>Hestia</span>
                    <strong>
                      {!hestia.complete
                        ? '--'
                        : hestia.positive
                          ? 'Positive'
                          : 'Negative'
                      }
                    </strong>
                  </div>
                </>

              )}

              {form.indication === 'LVT' && (

                <div>
                  <span>LVT assessment</span>
                  <strong>{lvtAssessment.complete ? lvtAssessment.status : 'Incomplete'}</strong>
                </div>

              )}

            </div>

          </section>

          <section className="ci-card ci-why-card">

            <SectionHeading title="Why we collect this?" />

            <div className="ci-why-content">

              {form.indication === 'NVAF' && (
                <>
                  <p><strong>CHA₂DS₂-VASc</strong> – Estimates stroke and systemic embolism risk.</p>
                  <p><strong>HAS-BLED</strong> – Identifies bleeding risk factors.</p>
                  <p><strong>AF Type</strong> – Documents the AF pattern.</p>
                </>
              )}

              {form.indication === 'DVT' && (
                <>
                  <p><strong>VTE-BLEED</strong> – Assesses bleeding risk during VTE anticoagulation.</p>
                  <p><strong>Provoking factors</strong> – Helps classify the VTE event.</p>
                  <p><strong>Previous VTE</strong> – Documents recurrence history.</p>
                </>
              )}

              {form.indication === 'PE' && (
                <>
                  <p><strong>sPESI</strong> – Estimates short-term PE mortality risk.</p>
                  <p><strong>Hestia</strong> – Assesses outpatient treatment suitability.</p>
                  <p><strong>VTE-BLEED</strong> – Assesses bleeding risk during anticoagulation.</p>
                </>
              )}

              {form.indication === 'LVT' && (
                <>
                  <p><strong>LVEF</strong> – Documents ventricular systolic function.</p>
                  <p><strong>Imaging</strong> – Identifies thrombus morphology and location.</p>
                  <p><strong>Embolism history</strong> – Documents previous embolic complications.</p>
                </>
              )}

            </div>

          </section>

          <section className="ci-clinical-reminder">

            <strong>Clinical Reminder</strong>

            <p>
              Scores and checklists are decision-support aids, not stand-alone
              prescribing instructions. Confirm the diagnosis, current clinical
              status, measured vital signs, laboratory results, contraindications,
              interactions and applicable regional product information before
              selecting or prescribing an anticoagulant.
            </p>
            {form.indication === 'DVT' && (
              <p>
                DVT location, provoking factors and previous VTE describe the event
                and recurrence context. VTE-BLEED assesses bleeding risk; it does
                not determine the initial anticoagulant dose or treatment duration.
              </p>
            )}
            {form.indication === 'PE' && (
              <p>
                sPESI estimates short-term mortality risk and Hestia screens for
                potential outpatient-management exclusions. Neither replaces
                haemodynamic assessment, imaging, biomarkers or clinician-led
                PE severity classification.
              </p>
            )}
            {form.indication === 'LVT' && (
              <p>
                LVT management requires specialist review of imaging, thrombus
                morphology, ventricular function and embolic history. No validated
                LVT-specific numerical score is calculated here; anticoagulant
                treatment may be outside the approved indication in some regions.
              </p>
            )}

          </section>

        </aside>

      </div>

    </div>
  );
}

export default ClinicalInfo;
