
import { useEffect, useMemo, useState } from 'react';
import './PatientDetails.css';

const initialPatient = {
  patientId: '',
  age: '',
  sex: 'male',
  height: '',
  weight: '',
  creatinine: '',
  liverStatus: 'Normal',
  sbp: '',
  dbp: '',
  heartRate: ''
};

function PatientDetails({ initialData = {}, onBack, onNext, onDraftChange }) {
  const [patient, setPatient] = useState(() => ({ ...initialPatient, ...(initialData || {}) }));
  const [error, setError] = useState('');

  // Re-hydrate the form if App.jsx restores the saved draft after this
  // component has mounted. JSON is used because App passes a fresh object
  // literal as initialData during renders.
  const initialDataKey = JSON.stringify(initialData || {});
  useEffect(() => {
    try {
      const restoredData = JSON.parse(initialDataKey);
      setPatient({ ...initialPatient, ...restoredData });
    } catch (restoreError) {
      console.error('Patient details could not be restored:', restoreError);
    }
  }, [initialDataKey]);

  const update = (e) => {
    const { name, value } = e.target;
    setPatient(previous => {
      const updatedPatient = { ...previous, [name]: value };
      // Save immediately from the input handler rather than waiting for
      // a later effect, reducing the chance of losing the latest keystroke.
      onDraftChange?.(updatedPatient);
      return updatedPatient;
    });
    setError('');
  };

  const calculations = useMemo(() => {
    const age = Number(patient.age);
    const height = Number(patient.height);
    const weight = Number(patient.weight);
    const creatinine = Number(patient.creatinine);

    const bmi =
      height > 0 && weight > 0
        ? weight / ((height / 100) ** 2)
        : null;

    const crcl =
      age > 0 && weight > 0 && creatinine > 0
        ? ((140 - age) * weight * (patient.sex === 'female' ? 0.85 : 1)) /
          (72 * creatinine)
        : null;

    let bmiStatus = 'Not available';

    if (bmi !== null) {
      if (bmi < 18.5) bmiStatus = 'Underweight';
      else if (bmi < 25) bmiStatus = 'Normal';
      else if (bmi < 30) bmiStatus = 'Overweight';
      else bmiStatus = 'Obesity';
    }

    return {
      bmi: bmi !== null ? bmi.toFixed(1) : '--',
      bmiStatus,
      crcl: crcl !== null && Number.isFinite(crcl)
        ? crcl.toFixed(1)
        : '--'
    };
  }, [patient]);

  const handleNext = () => {
    if (
      !patient.patientId.trim() ||
      !patient.age ||
      !patient.height ||
      !patient.weight ||
      !patient.creatinine
    ) {
      setError('Please complete all required patient details.');
      return;
    }

    if (
      Number(patient.age) < 18 ||
      Number(patient.age) > 120 ||
      Number(patient.height) <= 0 ||
      Number(patient.weight) <= 0 ||
      Number(patient.creatinine) <= 0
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

          <section className="patient-card">
            <div className="patient-card-heading">
              <span>👤</span>
              <h2>Demographics</h2>
            </div>

            <div className="patient-card-content patient-grid">

              <div className="patient-field">
                <label>Patient ID <b>*</b></label>
                <input
                  name="patientId"
                  value={patient.patientId}
                  onChange={update}
                  placeholder="e.g. P0001"
                  maxLength={30}
                />
              </div>

              <div className="patient-field">
                <label>Age <b>*</b></label>
                <div className="input-unit">
                  <input
                    name="age"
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
                <label>Sex <b>*</b></label>
                <div className="sex-options">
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
                <label>Height <b>*</b></label>
                <div className="input-unit">
                  <input
                    name="height"
                    type="number"
                    min="1"
                    value={patient.height}
                    onChange={update}
                    placeholder="170"
                  />
                  <span>cm</span>
                </div>
              </div>

              <div className="patient-field">
                <label>Weight <b>*</b></label>
                <div className="input-unit">
                  <input
                    name="weight"
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={patient.weight}
                    onChange={update}
                    placeholder="71.5"
                  />
                  <span>kg</span>
                </div>
              </div>

              <div className="calculation-box">
                <strong>▦ BMI: {calculations.bmi} kg/m²</strong>
                <span className="calculation-status">{calculations.bmiStatus}</span>
                <small>BMI = Weight / Height²</small>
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
                <label>Serum Creatinine <b>*</b></label>
                <div className="input-unit">
                  <input
                    name="creatinine"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={patient.creatinine}
                    onChange={update}
                    placeholder="1.1"
                  />
                  <span>mg/dL</span>
                </div>
              </div>

              <div className="calculation-box renal-result">
                <strong>▦ CrCl: {calculations.crcl} mL/min</strong>
                <small>Cockcroft–Gault estimated creatinine clearance</small>
                <small>Age, weight, sex and serum creatinine are used.</small>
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
                <label>Liver Status <b>*</b></label>
                <select
                  name="liverStatus"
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
                  <label>{label}</label>
                  <div className="input-unit">
                    <input
                      name={name}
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
              <div><span>Sex</span><strong>{patient.sex === 'male' ? 'Male' : 'Female'}</strong></div>
              <div><span>BMI</span><strong>{calculations.bmi} kg/m²</strong></div>
              <div><span>CrCl</span><strong>{calculations.crcl} mL/min</strong></div>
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
          Next: Clinical Information →
        </button>
      </div>

    </div>
  );
}

export default PatientDetails;
