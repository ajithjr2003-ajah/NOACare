import { measurement, restoreMeasurement } from './renalMeasurement.mjs';
import {
  normalizeWeight,
  normalizeHeight,
  convertClinicalValueOnUnitChange,
  SUPPORTED_WEIGHT_UNITS,
  SUPPORTED_HEIGHT_UNITS,
  SUPPORTED_CREATININE_UNITS,
  DEFAULT_CLINICAL_UNIT_PREFERENCES,
} from './universalClinicalUnits.mjs';
import { calculateBmi } from './clinicalRiskScores.js';

import { useMemo, useState } from 'react';
import './PatientDetails.css';
import { calculateCockcroftGault } from './cockcroftGault.mjs';

const buildInitialPatient = (userPreferences = {}) => {
  const prefWeight = userPreferences?.weightUnit || DEFAULT_CLINICAL_UNIT_PREFERENCES.weightUnit;
  const prefHeight = userPreferences?.heightUnit || DEFAULT_CLINICAL_UNIT_PREFERENCES.heightUnit;
  const prefCreatinine = userPreferences?.creatinineUnit || DEFAULT_CLINICAL_UNIT_PREFERENCES.creatinineUnit;
  return {
    patientId: '',
    age: '',
    sex: '',
    height: '',
    heightRaw: '',
    heightInches: '',
    heightUnit: prefHeight,
    weight: '',
    weightRaw: '',
    weightUnit: prefWeight,
    creatinine: '',
    creatinineRaw: '',
    creatinineUnit: prefCreatinine,
    liverStatus: 'Unknown',
    sbp: '',
    dbp: '',
    heartRate: ''
  };
};

function mergePatientWithPreferences(initialData = {}, userPreferences = {}) {
  const base = buildInitialPatient(userPreferences);
  const merged = { ...base, ...(initialData || {}) };
  // Legacy records store centimetres and kilograms without display fields.
  // Keep these units even if the current professional prefers another unit.
  for (const [field, unit] of [['height', 'cm'], ['weight', 'kg']]) {
    if (initialData?.[field + 'Raw'] == null && String(initialData?.[field] ?? '').trim() &&
        (initialData[field + 'Unit'] ?? unit) === unit) {
      merged[field + 'Unit'] = unit;
      merged[field + 'Raw'] = String(initialData[field]);
    }
  }
  if (initialData && Object.hasOwn(initialData, 'creatinine') && String(initialData.creatinine ?? '').trim() !== '') {
    return { ...merged, ...restoreMeasurement(initialData, 'creatinine') };
  }
  return {
    ...merged,
    creatinineUnit: initialData?.creatinineUnit || base.creatinineUnit,
  };
}

function PatientDetails({ initialData = {}, userPreferences = DEFAULT_CLINICAL_UNIT_PREFERENCES, onBack, onNext, onDraftChange }) {
  const [patient, setPatient] = useState(() => mergePatientWithPreferences(initialData, userPreferences));
  const [error, setError] = useState('');

  // Apply externally restored drafts before rendering children.
  const initialDataKey = JSON.stringify({ initialData: initialData || {}, userPreferences: userPreferences || {} });
  const [previousInitialDataKey, setPreviousInitialDataKey] = useState(initialDataKey);

  if (initialDataKey !== previousInitialDataKey) {
    setPreviousInitialDataKey(initialDataKey);
    try {
      const parsedState = JSON.parse(initialDataKey);
      setPatient(mergePatientWithPreferences(parsedState.initialData, parsedState.userPreferences));
    } catch (restoreError) {
      console.error('Patient details could not be restored:', restoreError);
    }
  }
const normalizeBodyDraft = (draft) => {
  const heightUnit = draft.heightUnit || 'cm';
  const heightRaw = draft.heightRaw ?? (heightUnit === 'cm' ? draft.height : '');
  const normHeight = normalizeHeight(heightRaw, heightUnit, draft.heightInches);
  const weightUnit = draft.weightUnit || 'kg';
  const weightRaw = draft.weightRaw ?? (weightUnit === 'kg' ? draft.weight : '');
  const normWeight = normalizeWeight(weightRaw, weightUnit);
  return {
    ...draft,
    heightUnit,
    heightRaw: heightRaw ?? '',
    height: normHeight.ok ? String(normHeight.cm) : '',
    weightUnit,
    weightRaw: weightRaw ?? '',
    weight: normWeight.ok ? String(normWeight.kg) : '',
  };
};

const update = (e) => {
    const { name, value } = e.target;
    let updatedPatient;
    if (name === 'creatinine') {
      updatedPatient = { ...patient, ...measurement(value, patient.creatinineUnit, 'creatinine') };
    } else if (name === 'creatinineUnit') {
      const converted = convertClinicalValueOnUnitChange({
        quantity: 'creatinine',
        rawValue: patient.creatinineRaw,
        fromUnit: patient.creatinineUnit || 'mg/dL',
        toUnit: value,
      });
      updatedPatient = { ...patient, ...measurement(converted.rawValue, value, 'creatinine') };
    } else if (name === 'weightUnit') {
      const converted = convertClinicalValueOnUnitChange({
        quantity: 'weight',
        rawValue: patient.weightRaw ?? patient.weight,
        fromUnit: patient.weightUnit || 'kg',
        toUnit: value,
      });
      updatedPatient = normalizeBodyDraft({ ...patient, weightUnit: value, weightRaw: converted.rawValue });
    } else if (name === 'weight') {
      updatedPatient = normalizeBodyDraft({ ...patient, weightRaw: value });
    } else if (name === 'heightUnit') {
      const converted = convertClinicalValueOnUnitChange({
        quantity: 'height',
        rawValue: patient.heightRaw ?? patient.height,
        extraValue: patient.heightInches ?? '',
        fromUnit: patient.heightUnit || 'cm',
        toUnit: value,
      });
      updatedPatient = normalizeBodyDraft({
        ...patient,
        heightUnit: value,
        heightRaw: converted.rawValue,
        heightInches: converted.extraValue || '',
      });
    } else if (name === 'height') {
      updatedPatient = normalizeBodyDraft({ ...patient, heightRaw: value });
    } else if (name === 'heightInches') {
      updatedPatient = normalizeBodyDraft({ ...patient, heightInches: value });
    } else {
      updatedPatient = { ...patient, [name]: value };
    }
    setPatient(updatedPatient);
    onDraftChange?.(updatedPatient);
    setError('');
  };

  const calculations = useMemo(() => {
    const age = Number(patient.age);
    const height = Number(patient.height);
    const weight = Number(patient.weight);

    const bmi = calculateBmi(height, weight);

    const crcl = calculateCockcroftGault({
      ageYears: age,
      weightKg: weight,
      sex: patient.sex,
      creatinineMgDl: patient.creatinine
    });

    let bmiStatus = 'Not available';

    if (bmi !== null) {
      if (bmi < 18.5) bmiStatus = 'Underweight';
      else if (bmi < 25) bmiStatus = 'Normal';
      else if (bmi < 30) bmiStatus = 'Overweight';
      else bmiStatus = 'Obesity';
    }

    return {
      bmi: bmi !== null ? bmi.toFixed(2) : '--',
      bmiStatus,
      crcl
    };
  }, [patient]);

  const handleNext = () => {
    if (
      !patient.patientId.trim() ||
      !patient.age ||
      !patient.height ||
      !patient.weight ||
      !String(patient.creatinine ?? '').trim()
    ) {
      setError('Please complete all required patient details, including serum creatinine.');
      return;
    }

    const enteredCreatinine = Number(patient.creatinine);
    if (calculations.crcl == null || !Number.isFinite(enteredCreatinine) || enteredCreatinine <= 0) {
      setError('Check age, sex, weight and positive serum creatinine with the selected unit.');
      return;
    }

    if (!['male', 'female'].includes(String(patient.sex || '').trim().toLowerCase())) {
      setError('Please explicitly select the patient sex.');
      return;
    }

    if (
      Number(patient.age) < 18 ||
      Number(patient.age) > 120 ||
      !Number.isInteger(Number(patient.age)) ||
      Number(patient.height) <= 0 ||
      Number(patient.height) > 250 ||
      Number(patient.weight) <= 0 ||
      Number(patient.weight) > 500
    ) {
      setError('Please enter valid patient measurements. This workflow currently supports adults aged 18–120.');
      return;
    }

    onNext({
      ...patient,
      bmi: calculations.bmi,
      bmiStatus: calculations.bmiStatus,
      crcl: calculations.crcl
    });
  };

  return (
    <div className="patient-workspace">

      <div className="patient-heading">
        <div>
          <span className="patient-eyebrow">PATIENT REGISTRATION</span>
          <h1>New Patient</h1>
          <p>Enter essential patient details to enable NOAC assessment.</p>
        </div>

        <div className="step-progress">
          {['Patient Details', 'Clinical Info', 'Lab & Vitals', 'Medication Details', 'Review & Result'].map((step, i) => (
            <div className="step-item" key={step}>
              <div className={`step-circle ${i === 0 ? 'step-current' : ''}`}>
                {i + 1}
              </div>
              <span className={i === 0 ? 'step-label-current' : ''}>
                {step}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="patient-layout">

        <div className="patient-form-column">

          <section className="patient-card" id="nc-dose-demographics" tabIndex={-1}>
            <div className="patient-card-heading">
              <span>👤</span>
              <h2>Demographics</h2>
            </div>

            <div className="patient-card-content patient-grid">

              <div className="patient-field">
                <label htmlFor="patient-patientId">Patient ID <b>*</b></label>
                <input
                  id="patient-patientId" name="patientId"
                  value={patient.patientId}
                  onChange={update}
                  placeholder="e.g. P0001"
                  maxLength={30}
                />
              </div>

              <div className="patient-field">
                <label htmlFor="patient-age">Age <b>*</b></label>
                <div className="input-unit">
                  <input
                    id="patient-age" name="age"
                    type="number"
                    min="18"
                    max="120"
                    value={patient.age}
                    onChange={update}
                    placeholder="Enter age"
                  />
                  <span>years</span>
                </div>
              </div>

              <div className="patient-field">
                <span id="patient-sex">Sex <b>*</b></span>
                <div className="sex-options" role="radiogroup" aria-labelledby="patient-sex">
                  <label>
                    <input
                      type="radio"
                      name="sex"
                      value="male"
                      checked={patient.sex === 'male'}
                      onChange={update}
                    />
                    Male
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="sex"
                      value="female"
                      checked={patient.sex === 'female'}
                      onChange={update}
                    />
                    Female
                  </label>
                </div>
              </div>

              <div className="patient-field">
                <label htmlFor="patient-height">Height <b>*</b></label>
                <select aria-label="Height unit" name="heightUnit" value={patient.heightUnit || 'cm'} onChange={update}>
                  {SUPPORTED_HEIGHT_UNITS.map((u) => (
                    <option key={u.value} value={u.value}>{u.label}</option>
                  ))}
                </select>
                <div className="input-unit">
                  <input
                    id="patient-height" name="height"
                    type="number"
                    min={patient.heightUnit === 'ft_in' ? '0' : '0.1'}
                    step="any"
                    value={patient.heightRaw ?? patient.height}
                    onChange={update}
                    placeholder={patient.heightUnit === 'm' ? '1.70' : patient.heightUnit === 'in' ? '67' : patient.heightUnit === 'ft' ? '5.58' : patient.heightUnit === 'ft_in' ? '5' : '170'}
                  />
                  <span>{patient.heightUnit === 'ft_in' ? 'ft' : (patient.heightUnit || 'cm')}</span>
                  {patient.heightUnit === 'ft_in' && (
                    <>
                      <input
                        id="patient-height-inches" name="heightInches"
                        type="number"
                        min="0"
                        max="11.99"
                        step="any"
                        aria-label="Height inches"
                        value={patient.heightInches ?? ''}
                        onChange={update}
                        placeholder="7"
                      />
                      <span>in</span>
                    </>
                  )}
                </div>
              </div>

              <div className="patient-field">
                <label htmlFor="patient-weight">Weight <b>*</b></label>
                <select aria-label="Weight unit" name="weightUnit" value={patient.weightUnit || 'kg'} onChange={update}>
                  {SUPPORTED_WEIGHT_UNITS.map((u) => (
                    <option key={u.value} value={u.value}>{u.label}</option>
                  ))}
                </select>
                <div className="input-unit">
                  <input
                    id="patient-weight" name="weight"
                    type="number"
                    min="0.1"
                    step="any"
                    value={patient.weightRaw ?? patient.weight}
                    onChange={update}
                    placeholder={patient.weightUnit === 'lb' ? '157.6' : patient.weightUnit === 'g' ? '71500' : patient.weightUnit === 'stone' ? '11.26' : '71.5'}
                  />
                  <span>{patient.weightUnit || 'kg'}</span>
                </div>
              </div>

              <div className="calculation-box">
                <strong>▦ BMI: {calculations.bmi} kg/m²</strong>
                <span className="calculation-status">{calculations.bmiStatus}</span>
                <small>BMI = Weight (kg) / Height (m)²</small>
              </div>

            </div>
          </section>

          <section className="patient-card">
            <div className="patient-card-heading">
              <span>🫘</span>
              <h2>Renal Function</h2>
            </div>

            <div className="patient-card-content renal-content">

              <div className="patient-field">
                <label htmlFor="patient-scr">Serum Creatinine <b>*</b></label>
                <select aria-label="Serum creatinine unit" name="creatinineUnit" value={patient.creatinineUnit} onChange={update}>
                  {SUPPORTED_CREATININE_UNITS.map((u) => (
                    <option key={u.value} value={u.value}>{u.label}</option>
                  ))}
                </select>
                <div className="input-unit">
                  <input
                    id="patient-scr" name="creatinine"
                    type="number"
                    min="0"
                    step="any"
                    value={patient.creatinineRaw}
                    onChange={update}
                    placeholder={patient.creatinineUnit === 'µmol/L' ? '97.24' : patient.creatinineUnit === 'mg/L' ? '11' : patient.creatinineUnit === 'mmol/L' ? '0.097' : '1.1'}
                  />
                  <span>{patient.creatinineUnit}</span>
                </div>
                <small>Changing units automatically converts your entered value. Normalized internal record stores mg/dL, kg, and cm with full precision.</small>
              </div>

              <div className="calculation-box renal-result" role="status">
                <strong>▦ CrCl: {calculations.crcl == null ? 'Not available' : `${calculations.crcl.toFixed(2)} mL/min`}</strong>
                <small>Cockcroft–Gault estimated creatinine clearance</small>
                <small>Uses actual weight and unrounded serum creatinine. Confirm weight selection in unusual body composition.</small>
              </div>

            </div>
          </section>

          <section className="patient-card">
            <div className="patient-card-heading">
              <span>🫀</span>
              <h2>Hepatic Function</h2>
            </div>

            <div className="patient-card-content">
              <div className="patient-field">
                <label htmlFor="patient-liverStatus">Liver Status <b>*</b></label>
                <select
                  id="patient-liverStatus" name="liverStatus"
                  value={patient.liverStatus}
                  onChange={update}
                >
                  <option>Normal</option>
                  <option>Mild impairment</option>
                  <option>Moderate impairment</option>
                  <option>Severe impairment</option>
                  <option>Unknown</option>
                </select>
              </div>
            </div>
          </section>

          <section className="patient-card">
            <div className="patient-card-heading">
              <span>🩺</span>
              <h2>Vital Signs <small>(Optional)</small></h2>
            </div>

            <div className="patient-card-content vital-grid">
              {[
                ['sbp', 'SBP', 'mmHg'],
                ['dbp', 'DBP', 'mmHg'],
                ['heartRate', 'Heart Rate', 'bpm']
              ].map(([name, label, unit]) => (
                <div className="patient-field" key={name}>
                  <label htmlFor={`patient-${name}`}>{label}</label>
                  <div className="input-unit">
                    <input
                      id={`patient-${name}`} name={name}
                      type="number"
                      min="1"
                      value={patient[name]}
                      onChange={update}
                      placeholder="--"
                    />
                    <span>{unit}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {error && (
            <div className="patient-error" role="alert">
              ⚠ {error}
            </div>
          )}

        </div>

        <aside className="patient-side-column">

          <section className="patient-card summary-card">
            <div className="patient-card-heading">
              <span>▣</span>
              <h2>Quick Summary</h2>
            </div>

            <div className="summary-content">
              <div><span>Age</span><strong>{patient.age || '--'} years</strong></div>
              <div><span>Sex</span><strong>{patient.sex === 'male' ? 'Male' : patient.sex === 'female' ? 'Female' : 'Not selected'}</strong></div>
              <div><span>BMI</span><strong>{calculations.bmi} kg/m²</strong></div>
              <div><span>CrCl</span><strong>{calculations.crcl == null ? 'Not available' : `${calculations.crcl.toFixed(2)} mL/min`}</strong></div>
              <div><span>Liver Status</span><strong>{patient.liverStatus}</strong></div>
            </div>
          </section>

          <section className="patient-card information-card">
            <div className="patient-card-heading">
              <span>ⓘ</span>
              <h2>Why we collect this?</h2>
            </div>

            <div className="information-content">
              <p><b>✓ Age & Weight</b> – Important for renal function estimation and selected NOAC dose criteria.</p>
              <p><b>✓ Sex</b> – Used in the Cockcroft–Gault calculation.</p>
              <p><b>✓ Serum Creatinine</b> – Required to estimate creatinine clearance.</p>
              <p><b>✓ Liver Status</b> – Important when assessing NOAC suitability and contraindications.</p>
              <p><b>✓ BMI</b> – Provides information about body size; it does not independently determine NOAC dose.</p>
            </div>
          </section>

          <div className="clinical-note">
            <strong>Clinical reminder</strong>
            <p>
              Calculations are preliminary decision-support estimates.
              Verify actual, ideal or adjusted body weight selection,
              renal function and product-specific prescribing criteria
              before making a clinical decision.
            </p>
          </div>

        </aside>

      </div>

      <div className="patient-actions">
        <button className="patient-back-button" onClick={onBack}>
          ← Back
        </button>

        <button className="patient-next-button" onClick={handleNext}>
          Next: Diagnosis &amp; Risk →
        </button>
      </div>

    </div>
  );
}

export default PatientDetails;
