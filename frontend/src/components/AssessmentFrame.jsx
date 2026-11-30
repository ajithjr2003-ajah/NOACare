import React from 'react';

const regionOptions = [
  { value: 'India', label: 'India — Indian prescribing references' },
  { value: 'USA', label: 'USA — US prescribing references' },
  { value: 'EU', label: 'EU — European prescribing references' }
];

export default function AssessmentFrame({
  step,
  children,
  regulatoryRegion = '',
  onRegulatoryRegionChange,
  registeredCountry = ''
}) {
  return (
    <div className="nc-assessment-frame">
      <header className="nc-brand-header">
        <div className="nc-brand" aria-label="NOACare">
          <img src="/assets/noacare-logo.png" alt="NOACare" />
        </div>
        <div className="nc-brand-divider" />
        <div className="nc-brand-caption">
          <strong>NOACare</strong>
          <span>Clinical Decision Support</span>
        </div>
        <div className="nc-header-context">PATIENT ASSESSMENT</div>
      </header>

      <section
        aria-label="Prescribing reference region"
        style={{
          width: 'min(100% - 32px, 1100px)',
          margin: '18px auto 0',
          padding: '16px 18px',
          border: '1px solid #dbe3ec',
          borderRadius: '12px',
          background: '#ffffff',
          boxSizing: 'border-box'
        }}
      >
        <label
          htmlFor="noacare-regulatory-region"
          style={{
            display: 'block',
            marginBottom: '7px',
            color: '#243247',
            fontWeight: 600,
            fontSize: '14px'
          }}
        >
          Prescribing reference region <span style={{ color: '#b42318' }}>*</span>
        </label>

        <select
          id="noacare-regulatory-region"
          value={regulatoryRegion}
          onChange={(event) => onRegulatoryRegionChange?.(event.target.value)}
          required
          style={{
            width: '100%',
            maxWidth: '440px',
            minHeight: '42px',
            padding: '9px 12px',
            border: '1px solid #b9c5d3',
            borderRadius: '8px',
            background: '#ffffff',
            color: '#243247',
            fontSize: '14px'
          }}
        >
          <option value="">Select the applicable reference region</option>
          {regionOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <p style={{ margin: '9px 0 0', color: '#526174', fontSize: '12px', lineHeight: 1.5 }}>
          {registeredCountry
            ? `Your registered account country is ${registeredCountry}. This is only a suggestion and does not determine the patient's prescribing jurisdiction.`
            : 'Select the jurisdiction whose approved product information and prescribing references apply to this patient.'}
        </p>
        <p style={{ margin: '5px 0 0', color: '#8a4b08', fontSize: '12px', lineHeight: 1.5 }}>
          Confirm the patient's applicable jurisdiction before using any clinical recommendation. Selecting a region does not mean that every NOAC rule is validated or approved for that region.
        </p>
      </section>

      <main className="nc-assessment-content" data-assessment-step={step}>
        {children}
      </main>
    </div>
  );
}
