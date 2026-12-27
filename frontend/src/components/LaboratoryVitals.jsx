import { measurement, restoreMeasurement } from './renalMeasurement.mjs';
import {
  convertClinicalValueOnUnitChange,
  SUPPORTED_CREATININE_UNITS,
} from './universalClinicalUnits.mjs';
import { useEffect, useMemo, useState , useRef } from 'react';
import './LaboratoryVitals.css';
import { calculateCockcroftGault } from './cockcroftGault.mjs';
import { calculateChildPugh } from './childPughCalculator.mjs';

const initialValues = {
  hemoglobin: '', hematocrit: '', platelets: '',
  serumCreatinine: '', egfr: '',
  renalReplacementStatus: 'UNKNOWN', renalFunctionStability: 'UNKNOWN', renalSpecialistReviewStatus: 'NOT_DOCUMENTED',
  ast: '', alt: '', bilirubin: '', albumin: '',
  astUpperLimitNormal: '', altUpperLimitNormal: '', bilirubinUpperLimitNormal: '',
  inr: '', pt: '', aptt: '',
  systolic: '', diastolic: '', heartRate: '',
  respiratoryRate: '', spo2: '', temperature: '',
  liverDisease: 'Unknown', cirrhosis: 'Unknown',
  encephalopathy: 'Unknown', ascites: 'Unknown',
  activeBleeding: 'Unknown'
};

const n = value => value === '' ? null : Number(value);

function status(value, low, high, unit, lowMessage, highMessage) {
  if (value === null || Number.isNaN(value)) {
    return { status: 'Not assessed', severity: 'not-assessed', range: `${low}–${high} ${unit}`, detail: 'No value entered. This must not be interpreted as normal.' };
  }
  if (value < low) return { status: 'Low', severity: 'caution', range: `${low}–${high} ${unit}`, detail: lowMessage || 'Below the illustrative adult reference interval.' };
  if (value > high) return { status: 'Elevated', severity: 'caution', range: `${low}–${high} ${unit}`, detail: highMessage || 'Above the illustrative adult reference interval.' };
  return { status: 'Within range', severity: 'normal', range: `${low}–${high} ${unit}`, detail: 'Within the illustrative adult reference interval.' };
}

// Child–Turcotte–Pugh (Child–Pugh) assessment. A score is shown only
// when all five components are available; missing data are never scored as normal.
// Cockcroft–Gault CrCl is recalculated from the current Step 3 serum creatinine.
// The serum creatinine field is explicitly recorded in mg/dL.
function firstEntered(...values) {
  return values.find(value =>
    value !== undefined && value !== null && String(value).trim() !== ''
  );
}

function calculateCurrentCrCl(patient, serumCreatinine) {
  const value = calculateCockcroftGault({
    ageYears: firstEntered(patient?.age, patient?.ageYears),
    weightKg: firstEntered(patient?.weight, patient?.bodyWeight, patient?.actualBodyWeight),
    sex: firstEntered(patient?.sex, patient?.gender),
    creatinineMgDl: serumCreatinine
  });
  return {
    value,
    reason: value == null
      ? 'Confirm adult age (18–120 years), actual body weight (kg), recorded sex and current serum creatinine (mg/dL).'
      : 'Estimate based on the current serum creatinine and recorded age, sex and actual body weight.'
  };
}

function makeResults(v, patient) {
  const female = /female|^f$/i.test(patient?.sex || '');
  const hb = n(v.hemoglobin), hct = n(v.hematocrit), plt = n(v.platelets);
  const cr = n(v.serumCreatinine), egfr = n(v.egfr);
  const ast = n(v.ast), alt = n(v.alt), bili = n(v.bilirubin), alb = n(v.albumin);
  const inr = n(v.inr), pt = n(v.pt), aptt = n(v.aptt);
  const sbp = n(v.systolic), dbp = n(v.diastolic), hr = n(v.heartRate);
  const rr = n(v.respiratoryRate), spo2 = n(v.spo2), temp = n(v.temperature);

  const rows = [
    { name: 'Haemoglobin', value: hb, unit: 'g/dL', ...status(hb, female ? 12.0 : 13.5, female ? 16.0 : 17.5, 'g/dL', 'Low haemoglobin may indicate anaemia or blood loss. Review symptoms, bleeding history and previous results.', 'Raised haemoglobin may reflect haemoconcentration or another condition.') },
    { name: 'Haematocrit', value: hct, unit: '%', ...status(hct, female ? 36 : 41, female ? 46 : 53, '%', 'Low haematocrit may accompany anaemia or blood loss.', 'Raised haematocrit may occur with haemoconcentration.') },
    { name: 'Platelets', value: plt, unit: '/µL', ...status(plt, 150000, 450000, '/µL', 'Thrombocytopenia: review cause, trend, bleeding symptoms and anticoagulation plan.', 'Raised platelet count: interpret with inflammation, iron deficiency and other causes.') },
    { name: 'Serum creatinine', value: cr, unit: 'mg/dL', status: cr === null ? 'Not assessed' : 'Entered', severity: cr === null ? 'not-assessed' : 'info', range: female ? '0.59–1.04 mg/dL (adult female; representative)' : '0.74–1.35 mg/dL (adult male; representative)', detail: 'Representative adult interval only. Creatinine varies with muscle mass, age, assay and laboratory. Review trend and local laboratory interval. Use Cockcroft–Gault CrCl for drug-specific NOAC decisions where required.' },
    { name: 'eGFR', value: egfr, unit: 'mL/min/1.73 m²', status: egfr === null ? 'Not assessed' : 'Entered', severity: egfr === null ? 'not-assessed' : 'info', range: '≥90 mL/min/1.73 m² is generally G1; interpret with kidney-damage markers', detail: 'eGFR category alone does not diagnose or exclude CKD. CKD requires persistence for at least 3 months or other evidence of kidney damage. It does not replace Cockcroft–Gault CrCl for NOAC dosing where CrCl is specified.' },
    { name: 'AST', value: ast, unit: 'U/L', ...status(ast, 10, 40, 'U/L', 'Low AST is usually not clinically significant.', 'Elevated AST: assess liver disease, medicines, muscle injury and clinical context.') },
    { name: 'ALT', value: alt, unit: 'U/L', ...status(alt, 7, 56, 'U/L', 'Low ALT is usually not clinically significant.', 'Elevated ALT: assess possible hepatocellular injury and clinical context.') },
    { name: 'Total bilirubin', value: bili, unit: 'mg/dL', ...status(bili, 0.1, 1.2, 'mg/dL', 'Low bilirubin is usually not clinically significant.', 'Raised bilirubin requires assessment for hepatic or biliary causes.') },
    { name: 'Albumin', value: alb, unit: 'g/dL', ...status(alb, 3.5, 5.0, 'g/dL', 'Low albumin may reflect liver dysfunction, inflammation, malnutrition or renal protein loss.', 'Raised albumin may occur with dehydration.') },
    { name: 'INR', value: inr, unit: '', status: inr === null ? 'Not assessed' : 'Entered', severity: inr === null ? 'not-assessed' : 'info', range: '0.8–1.2 (typical baseline, without vitamin K antagonist; lab-specific)', detail: 'Baseline interval only. INR does not quantify apixaban, dabigatran, edoxaban or rivaroxaban effect. Do not use it to adjust a NOAC dose; warfarin and liver disease alter interpretation.' },
    { name: 'PT', value: pt, unit: 'sec', status: pt === null ? 'Not assessed' : 'Entered', severity: pt === null ? 'not-assessed' : 'info', range: 'Use the reporting laboratory interval', detail: 'PT reference interval is reagent- and laboratory-dependent. PT response cannot reliably quantify NOAC anticoagulant activity.' },
    { name: 'aPTT', value: aptt, unit: 'sec', status: aptt === null ? 'Not assessed' : 'Entered', severity: aptt === null ? 'not-assessed' : 'info', range: 'Use the reporting laboratory interval', detail: 'aPTT reference interval is reagent- and laboratory-dependent. It is not a reliable quantitative NOAC measure; a normal result does not exclude relevant drug levels.' },
    { name: 'Systolic BP', value: sbp, unit: 'mmHg', ...status(sbp, 90, 120, 'mmHg', 'Low systolic BP: assess symptoms, haemodynamic stability and possible bleeding.', 'Raised systolic BP: recheck and assess cardiovascular context.') },
    { name: 'Diastolic BP', value: dbp, unit: 'mmHg', ...status(dbp, 60, 80, 'mmHg', 'Low diastolic BP: assess symptoms and haemodynamic status.', 'Raised diastolic BP: recheck and assess cardiovascular context.') },
    { name: 'Heart rate', value: hr, unit: 'bpm', ...status(hr, 60, 100, 'bpm', 'Low resting heart rate: interpret with symptoms, medicines and baseline.', 'Raised resting heart rate: assess pain, fever, dehydration and arrhythmia.') },
    { name: 'Respiratory rate', value: rr, unit: '/min', ...status(rr, 12, 20, '/min', 'Low respiratory rate: assess respiratory status and clinical stability.', 'Raised respiratory rate: assess respiratory distress and acute illness.') },
    { name: 'SpO₂', value: spo2, unit: '%', ...status(spo2, 95, 100, '%', 'Low oxygen saturation: recheck and interpret with symptoms and baseline.', 'Value above expected range; verify measurement.') },
    { name: 'Temperature', value: temp, unit: '°C', ...status(temp, 36.5, 37.5, '°C', 'Below usual adult reference; assess measurement and context.', 'Raised temperature: assess for infection or inflammation.') }
  ];

  if (plt !== null && plt < 25000) {
    const r = rows.find(x => x.name === 'Platelets');
    Object.assign(r, { status: 'Very low', severity: 'critical', detail: 'Platelets below 25,000/µL: urgent clinician/haematology assessment. This is not a universal NOAC contraindication threshold.' });
  } else if (plt !== null && plt < 50000) {
    const r = rows.find(x => x.name === 'Platelets');
    Object.assign(r, { status: 'High-priority review', severity: 'critical', detail: 'Platelets below 50,000/µL: prompt specialist review. Decisions depend on indication, bleeding risk and clinical context.' });
  } else if (plt !== null && plt < 100000) {
    const r = rows.find(x => x.name === 'Platelets');
    Object.assign(r, { status: 'Low – review', severity: 'caution', detail: 'Platelets below 100,000/µL: review cause, trend and suitability of anticoagulation with the treating clinician.' });
  }

  if (sbp !== null && sbp > 160) {
    const r = rows.find(x => x.name === 'Systolic BP');
    Object.assign(r, { status: 'High – review', severity: 'critical', detail: 'SBP above 160 mmHg is relevant to the uncontrolled-hypertension component of HAS-BLED in AF. Manage BP; this does not automatically mean stopping a NOAC.' });
  }
  if (spo2 !== null && spo2 < 90) {
    const r = rows.find(x => x.name === 'SpO₂');
    Object.assign(r, { status: 'Very low', severity: 'critical', detail: 'Markedly low oxygen saturation: urgent clinical assessment, considering baseline and measurement accuracy.' });
  }

  const warnings = rows.filter(r => r.severity === 'critical' || r.severity === 'caution');
  if (v.activeBleeding === 'Yes') warnings.unshift({ name: 'Active bleeding', status: 'Reported', severity: 'critical', detail: 'Active bleeding reported: urgent clinician assessment is required before any anticoagulation decision.' });
  if (v.activeBleeding === 'Unknown') warnings.unshift({ name: 'Active bleeding status', status: 'Not assessed', severity: 'caution', detail: 'Confirm bleeding status. Unknown must not be treated as No.' });
  if (v.liverDisease === 'Yes' || v.cirrhosis === 'Yes') warnings.push({ name: 'Liver disease history', status: 'Review required', severity: 'caution', detail: 'Review diagnosis, synthetic function, coagulopathy and individual product information. Do not infer Child–Pugh class from liver enzymes alone.' });
  if (v.cirrhosis === 'Yes' || v.liverDisease === 'Yes') {
    const cp = calculateChildPugh(v);
    warnings.push({ name: 'Child–Pugh liver assessment', status: cp.complete ? `Class ${cp.category} (${cp.total} points)` : 'Incomplete', severity: cp.complete && cp.category !== 'A' ? 'critical' : 'caution', detail: cp.complete ? 'Review the drug-specific hepatic impairment restrictions and product information before any anticoagulant decision.' : cp.message });
  }

  return { rows, warnings };
}

function Field({ label, name, value, onChange, unit, placeholder = 'Enter value', step = 'any' }) {
  return <label className="lv-field">
    <span>{label}</span>
    <div className="lv-input-wrap">
      <input type="number" min="0" step={step} id={`lv-${name}`} name={name} value={value} onChange={onChange} placeholder={placeholder} />
      {unit && <small>{unit}</small>}
    </div>
  </label>;
}

function SelectField({ label, name, value, onChange, options }) {
  return <label className="lv-field">
    <span>{label}</span>
    <select id={`lv-${name}`} name={name} value={value} onChange={onChange}>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  </label>;
}

function ResultItem({ item }) {
  return <article className="lv-result-item">
    <div className="lv-result-top">
      <strong>{item.name}</strong>
      <span className={`lv-status ${item.severity}`}>{item.status}</span>
    </div>
    <div className="lv-result-detail">
      {item.value === null ? 'No value entered' : `${item.value} ${item.unit || ''}`}
      {item.range && <span>Reference: {item.range}</span>}
    </div>
    <p>{item.detail}</p>
  </article>;
}

export default function LaboratoryVitals({ patient = {}, clinicalInfo = null, initialData = {}, onBack, onNext, onDraftChange }) {
  const [values, setValues] = useState(() => ({
    ...initialValues,
    ...(initialData || {}),
    ...(initialData && Object.hasOwn(initialData, 'serumCreatinine')
      ? restoreMeasurement(initialData, 'serumCreatinine')
      : restoreMeasurement(initialData?.creatinine != null ? initialData : patient, 'creatinine', 'serumCreatinine')),
    systolic: firstEntered(initialData?.systolic, patient?.sbp) != null
      ? String(firstEntered(initialData?.systolic, patient?.sbp))
      : '',
    diastolic: firstEntered(initialData?.diastolic, patient?.dbp) != null
      ? String(firstEntered(initialData?.diastolic, patient?.dbp))
      : '',
    heartRate: firstEntered(initialData?.heartRate, patient?.heartRate) != null
      ? String(firstEntered(initialData?.heartRate, patient?.heartRate))
      : ''
  }));
  const [showAll, setShowAll] = useState(false);

  const onDraftChangeRef = useRef(onDraftChange);

  useEffect(() => {
    onDraftChangeRef.current = onDraftChange;
  }, [onDraftChange]);

  useEffect(() => {
    onDraftChangeRef.current?.(values);
  }, [values]);

  const update = event => {
    const { name, value } = event.target;
    setValues(previous => {
      let measurementUpdate = null;
      if (name === 'serumCreatinine') {
        measurementUpdate = measurement(value, previous.serumCreatinineUnit, 'serumCreatinine');
      } else if (name === 'serumCreatinineUnit') {
        const converted = convertClinicalValueOnUnitChange({
          quantity: 'creatinine',
          rawValue: previous.serumCreatinineRaw,
          fromUnit: previous.serumCreatinineUnit || 'mg/dL',
          toUnit: value,
        });
        measurementUpdate = measurement(converted.rawValue, value, 'serumCreatinine');
      }
      return {
        ...previous,
        ...(measurementUpdate || { [name]: value }),
        ...(['serumCreatinine', 'serumCreatinineUnit', 'renalReplacementStatus', 'renalFunctionStability'].includes(name) &&
          (name === 'serumCreatinine' || previous[name] !== value) ? { renalSpecialistReviewStatus: 'NOT_DOCUMENTED' } : {})
      };
    });
  };
  const interpretation = useMemo(() => makeResults(values, patient), [values, patient]);
  const childPugh = useMemo(() => calculateChildPugh(values), [values]);
  const showChildPugh = values.liverDisease === 'Yes' || values.cirrhosis === 'Yes';
  const recordedHepaticSymptoms = ['Grade 1–2','Grade 3–4'].includes(values.encephalopathy) || ['Mild','Moderate–severe'].includes(values.ascites);
  const showHepaticFields = showChildPugh || recordedHepaticSymptoms;
  const crclCalculation = useMemo(
    () => calculateCurrentCrCl(patient, values.serumCreatinine),
    [patient, values.serumCreatinine]
  );
  const crcl = crclCalculation.value;
  const crclText = crcl == null ? 'Not available' : `${crcl.toFixed(2)} mL/min`;
  const entered = Object.entries(values).filter(([key, value]) =>
    !['liverDisease', 'cirrhosis', 'activeBleeding'].includes(key) && value !== ''
  ).length;
  const shownRows = showAll ? interpretation.rows : interpretation.rows.filter(r => r.value !== null);

  const continueNext = () => {
    const currentCreatinine = n(values.serumCreatinine);
    if (crcl === null || currentCreatinine === null || !Number.isFinite(currentCreatinine) || currentCreatinine <= 0) {
      window.alert('Check current serum creatinine, its unit, age, recorded sex and actual weight before continuing.');
      return;
    }

    const clinicalBleeding = String(clinicalInfo?.activeMajorBleeding || '').trim();
    const laboratoryBleeding = String(values.activeBleeding || '').trim();
    if (['Yes', 'No'].includes(clinicalBleeding) &&
        ['Yes', 'No'].includes(laboratoryBleeding) &&
        clinicalBleeding !== laboratoryBleeding) {
      window.alert('Active bleeding answers conflict between Clinical Information and Laboratory & Vitals. Review both sections and make them consistent before continuing.');
      return;
    }

    const current = { ...values };
    delete current.creatinine;
    delete current.cockcroftGaultCrCl;
    // The displayed verified calculation supersedes a legacy class on submission.
    if (showChildPugh && childPugh.complete) delete current.childPughCategory;
    onNext?.({
      ...current,
      crcl,
      crclCalculation,
      interpretation: interpretation,
      childPugh: showChildPugh ? childPugh : null
    });
  };

  return <div className="lv-page">
    <header className="lv-header">
      <div>
        <div className="lv-eyebrow">NOACare / Patient assessment</div>
        <h1>Laboratory &amp; Vitals</h1>
        <p>Step 3 of 5 · Enter available results and review clinical safety factors.</p>
      </div>
      <div className="lv-step-chip">STEP 03 / 05</div>
    </header>

    <div className="lv-progress">
      {['Patient Details', 'Clinical Information', 'Laboratory & Vitals', 'Medications', 'Review'].map((step, i) =>
        <div className={`lv-progress-step ${i <= 2 ? 'completed' : ''}`} key={step}>
          <span>{i + 1}</span><small>{step}</small>
        </div>
      )}
    </div>

    <div className="lv-layout">
      <main className="lv-main">
        <section className="lv-card">
          <div className="lv-card-heading"><div><span className="lv-section-number">01</span><h2>Complete Blood Count</h2><p>Review anaemia and platelet status.</p></div><span className="lv-card-icon">CBC</span></div>
          <div className="lv-fields-grid">
            <Field label="Haemoglobin" name="hemoglobin" value={values.hemoglobin} onChange={update} unit="g/dL" placeholder="e.g. 13.5" />
            <Field label="Haematocrit" name="hematocrit" value={values.hematocrit} onChange={update} unit="%" placeholder="e.g. 42" />
            <Field label="Platelet count" name="platelets" value={values.platelets} onChange={update} unit="/µL" placeholder="e.g. 250000" step="1" />
          </div>
          <p className="lv-helper">Representative adult reference intervals (not universal cutoffs). Use the reporting laboratory's validated interval when available; interpret by age, sex, pregnancy status, method and clinical context.</p>
        </section>

        <section className="lv-card" id="nc-dose-renal" tabIndex={-1}>
          <div className="lv-card-heading"><div><span className="lv-section-number">02</span><h2>Renal Profile</h2><p>Renal function informs drug-specific eligibility and dose assessment.</p></div><span className="lv-card-icon">RENAL</span></div>
          <div className="lv-fields-grid">
            <SelectField label="Serum creatinine unit (converts existing value)" name="serumCreatinineUnit" value={values.serumCreatinineUnit} onChange={update} options={SUPPORTED_CREATININE_UNITS} />
            <Field label="Serum creatinine" name="serumCreatinine" value={values.serumCreatinineRaw} onChange={update} unit={values.serumCreatinineUnit} />
            <Field label="eGFR (optional)" name="egfr" value={values.egfr} onChange={update} unit="mL/min/1.73 m²" placeholder="e.g. 85" />
            <SelectField label="Renal replacement therapy" name="renalReplacementStatus" value={values.renalReplacementStatus} onChange={update}
              options={[{ value: 'UNKNOWN', label: 'Unknown' }, { value: 'NONE', label: 'None verified' },
                { value: 'INTERMITTENT_HEMODIALYSIS', label: 'Intermittent haemodialysis' },
                { value: 'PERITONEAL_DIALYSIS', label: 'Peritoneal dialysis' },
                { value: 'CONTINUOUS_RENAL_REPLACEMENT', label: 'Continuous renal replacement therapy' }]} />
            <SelectField label="Renal function stability" name="renalFunctionStability" value={values.renalFunctionStability} onChange={update}
              options={[{ value: 'UNKNOWN', label: 'Unknown' }, { value: 'STABLE', label: 'Stable and verified' },
                { value: 'UNSTABLE', label: 'Unstable or acute change' }]} />
            {(['INTERMITTENT_HEMODIALYSIS', 'PERITONEAL_DIALYSIS', 'CONTINUOUS_RENAL_REPLACEMENT'].includes(values.renalReplacementStatus) ||
                values.renalFunctionStability === 'UNSTABLE' || (crcl !== null && crcl < 15)) && (
              <SelectField label="Specialist renal plan" name="renalSpecialistReviewStatus" value={values.renalSpecialistReviewStatus} onChange={update}
                options={[{ value: 'NOT_DOCUMENTED', label: 'Review pending' },
                  { value: 'REVIEW_DOCUMENTED', label: 'Specialist plan documented in the clinical record' }]} />
            )}
            <div className="lv-readonly-field" role="status"><span>Live Cockcroft–Gault CrCl</span><strong>{crclText}</strong><small>{crclCalculation.reason} Confirm actual weight is appropriate in unusual body composition. Drug-specific checks use the unrounded estimate. Confirm renal function stability and measurement recency.</small></div>
          </div>
          <div className="lv-info-note"><strong>Important:</strong> eGFR ≥90 is generally G1, but does not by itself establish normal kidney health. CKD classification also depends on kidney-damage markers and persistence. NOAC renal dosing is indication- and drug-specific. Do not substitute eGFR for Cockcroft–Gault CrCl where CrCl is specified.</div>
        </section>

        <section className="lv-card" id="nc-dose-liver" tabIndex={-1}>
          <div className="lv-card-heading"><div><span className="lv-section-number">03</span><h2>Liver Profile &amp; Coagulation</h2><p>Record hepatic and baseline coagulation information.</p></div><span className="lv-card-icon">LIVER</span></div>
          <div className="lv-fields-grid">
            <Field label="AST" name="ast" value={values.ast} onChange={update} unit="U/L" placeholder="e.g. 25" />
            <Field label="ALT" name="alt" value={values.alt} onChange={update} unit="U/L" placeholder="e.g. 30" />
            <Field label="Total bilirubin" name="bilirubin" value={values.bilirubin} onChange={update} unit="mg/dL" placeholder="e.g. 0.8" />
            <Field label="AST laboratory upper limit" name="astUpperLimitNormal" value={values.astUpperLimitNormal} onChange={update} unit="U/L" />
            <Field label="ALT laboratory upper limit" name="altUpperLimitNormal" value={values.altUpperLimitNormal} onChange={update} unit="U/L" />
            <Field label="Bilirubin laboratory upper limit" name="bilirubinUpperLimitNormal" value={values.bilirubinUpperLimitNormal} onChange={update} unit="mg/dL" />
            <Field label="Albumin" name="albumin" value={values.albumin} onChange={update} unit="g/dL" placeholder="e.g. 4.0" />
            <Field label="INR" name="inr" value={values.inr} onChange={update} placeholder="e.g. 1.0" />
            <Field label="PT" name="pt" value={values.pt} onChange={update} unit="sec" placeholder="Optional" />
            <Field label="aPTT" name="aptt" value={values.aptt} onChange={update} unit="sec" placeholder="Optional" />
          </div>
          <div className="lv-fields-grid lv-fields-grid-two">
            <SelectField label="Significant chronic liver disease?" name="liverDisease" value={values.liverDisease} onChange={update} options={[{value:'Unknown',label:'Unknown / Not assessed'},{value:'No',label:'No'},{value:'Yes',label:'Yes'}]} />
            <SelectField label="Known cirrhosis?" name="cirrhosis" value={values.cirrhosis} onChange={update} options={[{value:'Unknown',label:'Unknown / Not assessed'},{value:'No',label:'No'},{value:'Yes',label:'Yes'}]} />
          </div>
          {showHepaticFields && (
            <section id="nc-dose-child-pugh" tabIndex={-1} className="lv-child-pugh-panel" aria-live="polite">
              {!showChildPugh && <p className="lv-warning-note">Recorded ascites or encephalopathy needs clinical reconciliation. These findings alone do not establish chronic liver disease or cirrhosis. Verify the clinical context and retain accurate findings.</p>}
              <div className="lv-child-pugh-heading">
                <div><span className="lv-side-kicker">HEPATIC FUNCTION ASSESSMENT</span><h3>Child–Turcotte–Pugh (Child–Pugh) Score</h3><p>Complete all five components when cirrhosis or significant chronic liver disease is present.</p></div>
                <div className={`lv-child-pugh-total ${childPugh.complete ? `class-${childPugh.category.toLowerCase()}` : 'incomplete'}`}><strong>{showChildPugh && childPugh.complete ? `${childPugh.total}/15` : '--/15'}</strong><span>{!showChildPugh ? 'Context review required' : childPugh.complete ? `Class ${childPugh.category}` : 'Incomplete'}</span></div>
              </div>
              <div className="lv-fields-grid lv-fields-grid-two lv-child-pugh-selects">
                <SelectField label="Hepatic encephalopathy" name="encephalopathy" value={values.encephalopathy} onChange={update} options={[{value:'Unknown',label:'Select severity'},{value:'No',label:'Absent'},{value:'Grade 1–2',label:'Grade 1–2 (controlled with medication)'},{value:'Grade 3–4',label:'Grade 3–4 (refractory / chronic)'}]} />
                <SelectField label="Ascites" name="ascites" value={values.ascites} onChange={update} options={[{value:'Unknown',label:'Select severity'},{value:'No',label:'Absent'},{value:'Mild',label:'Mild (diuretic-responsive)'},{value:'Moderate–severe',label:'Moderate–severe (diuretic-refractory)'}]} />
              </div>
              <div className="lv-child-pugh-table">
                <div className="lv-child-pugh-row head"><span>Parameter</span><span>Entered value</span><span>Points</span></div>
                {childPugh.items.map(item => <div className="lv-child-pugh-row" key={item.name}><span><strong>{item.name}</strong><small>{item.criteria}</small></span><span>{item.value}</span><strong>{item.points == null ? '”' : `${item.points} / 3`}</strong></div>)}
              </div>
              <p className={`lv-child-pugh-message ${childPugh.complete ? 'complete' : 'pending'}`}>{showChildPugh ? childPugh.message : 'Reconcile clinical context before interpreting a Child–Pugh score.'}</p>
              {showChildPugh && childPugh.complete && (
                <div className="lv-warning-note">
                  <strong>Prescribing review required:</strong> Child–Pugh class is a hepatic impairment assessment, not a standalone NOAC dose calculator. Check the selected medicine's current product information for the selected jurisdiction, assess hepatic coagulopathy and the full clinical context, and obtain specialist review when indicated. Do not apply one class-based rule to every NOAC.
                </div>
              )}
              <div className="lv-warning-note"><strong>Important clinical limitations:</strong> INR can be altered by warfarin, liver disease and some anticoagulants; do not interpret it as a quantitative NOAC level. If the patient is anticoagulated or INR reliability is uncertain, obtain clinician/specialist interpretation. Child–Pugh class does not independently determine a NOAC dose.</div>
            </section>
          )}
          <div className="lv-warning-note"><strong>NOAC monitoring note:</strong> PT, INR and aPTT do not reliably quantify NOAC anticoagulant effect. Do not adjust a NOAC dose using INR.</div>
        </section>

        <section className="lv-card">
          <div className="lv-card-heading"><div><span className="lv-section-number">04</span><h2>Vital Signs</h2><p>Record the patient's current observations.</p></div><span className="lv-card-icon">VITALS</span></div>
          <div className="lv-fields-grid">
            <Field label="Systolic BP" name="systolic" value={values.systolic} onChange={update} unit="mmHg" placeholder="e.g. 120" step="1" />
            <Field label="Diastolic BP" name="diastolic" value={values.diastolic} onChange={update} unit="mmHg" placeholder="e.g. 80" step="1" />
            <Field label="Heart rate" name="heartRate" value={values.heartRate} onChange={update} unit="bpm" placeholder="e.g. 76" step="1" />
            <Field label="Respiratory rate" name="respiratoryRate" value={values.respiratoryRate} onChange={update} unit="/min" placeholder="e.g. 18" step="1" />
            <Field label="SpO₂" name="spo2" value={values.spo2} onChange={update} unit="%" placeholder="e.g. 98" step="1" />
            <Field label="Temperature (optional)" name="temperature" value={values.temperature} onChange={update} unit="°C" placeholder="e.g. 37.0" />
          </div>
          <div className="lv-fields-grid lv-fields-grid-two">
            <SelectField label="Active bleeding suspected or reported?" name="activeBleeding" value={values.activeBleeding} onChange={update} options={[{value:'Unknown',label:'Unknown / Not assessed'},{value:'No',label:'No'},{value:'Yes',label:'Yes – urgent review'}]} />
          </div>
        </section>

        <section className="lv-card">
          <div className="lv-card-heading">
            <div><span className="lv-section-number">05</span><h2>Laboratory Interpretation</h2><p>Live interpretation of values entered above.</p></div>
            <button type="button" className="lv-text-button" onClick={() => setShowAll(x => !x)}>{showAll ? 'Show entered values' : 'Show all parameters'}</button>
          </div>
          <div className="lv-results-list">
            {shownRows.length ? shownRows.map(item => <ResultItem key={item.name} item={item} />) :
              <div className="lv-empty-state"><strong>No laboratory values entered yet</strong><p>Enter available results to see interpretations here.</p></div>}
          </div>
        </section>
      </main>

      <aside className="lv-sidebar">
        <section className="lv-side-card">
          <div className="lv-side-title"><div><span className="lv-side-kicker">ASSESSMENT STATUS</span><h3>Clinical overview</h3></div><span className="lv-live-dot">LIVE</span></div>
          <div className="lv-summary-stat"><strong>{entered}</strong><span>Values entered</span></div>
          <div className="lv-summary-stat"><strong>{interpretation.warnings.length}</strong><span>Items requiring attention</span></div>
          <div className="lv-crcl-box"><span>Calculated CrCl</span><strong>{crclText}</strong></div>
        </section>

        <section className="lv-side-card">
          <div className="lv-side-title"><div><span className="lv-side-kicker">LIVE MONITORING</span><h3>Clinical warnings</h3></div></div>
          {interpretation.warnings.length ? <div className="lv-warning-list">
            {interpretation.warnings.map((w, i) => <div className={`lv-warning-item ${w.severity}`} key={`${w.name}-${i}`}>
              <span className="lv-warning-mark">!</span><div><strong>{w.name}</strong><small>{w.status}</small><p>{w.detail}</p></div>
            </div>)}
          </div> : <div className="lv-no-warning"><strong>No entered values currently trigger a warning.</strong><p>Missing information is not assumed to be normal.</p></div>}
        </section>

        <section className="lv-side-card lv-reference-card">
          <h3>Interpretation guide</h3>
          <div className="lv-legend-row"><i className="normal" /> Within range</div>
          <div className="lv-legend-row"><i className="caution" /> Caution / review</div>
          <div className="lv-legend-row"><i className="critical" /> Critical / urgent review</div>
          <div className="lv-legend-row"><i className="not-assessed" /> Not assessed</div>
          <p>Intervals shown are representative adult values, not a single worldwide standard. The reporting laboratory's validated interval takes precedence. These flags support review; they do not prescribe or adjust anticoagulants.</p>
        </section>
      </aside>
    </div>

    <div className="lv-bottom-bar">
      <button type="button" className="lv-back-button" onClick={onBack}>← Back</button>
      <div className="lv-bottom-info"><span>Step 3 of 5</span><strong>Laboratory &amp; Vitals</strong></div>
      <button type="button" className="lv-next-button" onClick={continueNext}>Next: Medicines &amp; Switching <span>→</span></button>
    </div>
  </div>;
}



