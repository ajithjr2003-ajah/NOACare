// Documentary evidence, not patient-specific prescribing logic.
// CDSCO 2025 approval list, October edition, page 1, row 5 (reviewed 2026-12-12).
const edoxabanRegulatoryReference = Object.freeze({
  title: 'CDSCO 2025 new drug approval list, page 1, row 5',
  url: 'https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadApprovalNewDrugs/List%20of%20New%20Drugs%20approved%20in%20the%20year%202025%20oct.pdf',
  approvalDate: '2025-02-20',
  scope: 'Indian approval list records edoxaban tablets (15, 30 and 60 mg strengths) for eligible adults with NVAF and for DVT/PE treatment and recurrence prevention.',
  limitation: 'This is a drug approval-list entry, not the current approved Supexa prescribing information or proof of product-specific permission. No dosing or switching rule is activated.'
});
const sources = Object.freeze({
  PRADAXA: 'Pradaxa India PI, uploaded revision 2020-01-03, section 4.2, pages 2–3',
  RIVAXA: 'Rivaxa PI, version 5.0, 30 May 2024, section 4.2, pages 2–4'
});
export function getIndiaProductEvidence({ region, drug, product, indication } = {}) {
  if (typeof region !== 'string' || !['INDIA','IN'].includes(region.trim().toUpperCase()) || typeof drug !== 'string') return null;
  const d = drug.trim().toLowerCase();
  if (indication != null && typeof indication !== 'string') return null;
  const i = (indication ?? '').trim().toUpperCase();
  if (product != null && typeof product !== 'string') return null;
  if (d === 'edoxaban' && product === 'SUPEXA_OD_INDIA_PI' && ['NVAF','DVT','PE'].includes(i)) return {
    product, regulatoryReference: edoxabanRegulatoryReference, source: 'Zuventus Supexa OD manufacturer information, sections 4.1–4.5',
    sourceUrl: 'https://www.zuventus.com/products/supexa-od-15-tablets',
    rows: [
      'Documentary standard regimen: 60 mg orally once daily; section 4.2 describes 30 mg once daily for CrCl 15–50 mL/min, weight at most 60 kg or specified P-gp inhibitors.',
      ...(i === 'NVAF' ? ['High CrCl requires individualized benefit-risk review.'] : ['VTE treatment requires at least five days of initial parenteral anticoagulation; no simultaneous administration.']),
      'CrCl below 15 mL/min or dialysis: use not recommended.',
      'Unresolved label conflict: section 4.2 gives an age-80 reduction but also states no elderly reduction; section 4.4 restricts 15 mg monotherapy. HIV protease inhibitor wording also conflicts.',
      'Current marketing authorization and reconciled manufacturer instructions require verification. No patient-specific dose or switch timing is generated.'
    ], referenceOnly: true, actionable: false, requiresClinicianApproval: true
  };
  if (d === 'edoxaban' && product) return null;
  if (d === 'edoxaban') return { product: null, source: null, regulatoryReference: edoxabanRegulatoryReference, rows: ['Indian prescribing information and current product authorisation require verification. Bioequivalence evidence alone is insufficient.'], referenceOnly: true, actionable: false, requiresClinicianApproval: true };
  if (!['NVAF','DVT','PE'].includes(i)) return null;
  let rows;
  if (d === 'dabigatran' && product === 'DABLEXA') {
    const rows = i === 'NVAF' ? ['The Dablexa document describes renal dose bands and renal-dependent provisions for dronedarone and systemic ketoconazole that differ from AFOGATRAN and historical Pradaxa. Verify current product-specific instructions.'] : ['The Dablexa document describes a 5–10 day parenteral lead-in and separate recurrence prevention after prior treatment. VTE renal and P-gp restrictions differ from AF.'];
    return {product, source:'Abbott Dablexa PI v4.0, 20 February 2024, section 4.2, p. 2',sourceUrl:'https://www.abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf#page=2',rows:[...rows,'Current product permission and controlled PI must be verified. No patient dose or treatment plan is generated.'],referenceOnly:true,actionable:false,requiresClinicianApproval:true};
  }
  if (d === 'dabigatran' && product === 'AFOGATRAN') {
    // Manufacturer's February 2026 document, pp. 2, 4–5, 42.
    // The NVAF reference is never a patient-specific candidate. The product's
    // VTE indication is unresolved: do not display a VTE dose from this table.
    const source = 'Torrent AFOGATRAN PI, February 2026, sections 4.1–4.2 and 11–12';
    const rows = i === 'NVAF' ? [
      'Documentary adult NVAF regimen: 150 mg twice daily in the manufacturer table. The table lists 110 mg twice daily for age 80 or above or concomitant verapamil.',
      'Individual review of the alternatives is required with moderate renal impairment, age 75–79, gastrointestinal conditions or increased bleeding risk. CrCl below 30 mL/min is contraindicated.',
      'This source discusses VKA and parenteral transitions; verify the actual product, current permission, renal function, concomitant medicines and transition details with the clinician before any change.',
      'Reference only: no patient-specific dose, frequency, switch timing or product authorization is established.'
    ] : ['Section 4.1 identifies adult AF but the dosing section also discusses VTE. VTE authorization is unresolved; no VTE regimen is displayed.'];
    return {product, source, rows, referenceOnly:true, actionable:false, requiresClinicianApproval:true};
  }
  if (d === 'dabigatran' && product === 'PRADAXA') {
    rows = [i === 'NVAF' ? 'Label standard: 150 mg twice daily.' : 'Label standard: 150 mg twice daily after at least 5 days of parenteral anticoagulation.', 'Label reduction: 110 mg twice daily for age 80 or older or concomitant verapamil.', 'Age 75–79, moderate renal impairment, gastrointestinal disease or increased bleeding risk require individual assessment.', 'CrCl below 30 mL/min is contraindicated for these indications.'];
  } else if (d === 'rivaroxaban' && product === 'RIVAXA') {
    rows = i === 'NVAF' ? ['Label standard: 20 mg once daily.', 'CrCl 30–49 mL/min: 15 mg once daily. Severe renal impairment requires separate review.'] : ['Label initial treatment: 15 mg twice daily for 21 days, then 20 mg once daily.', 'Extended prevention after at least 6 months: 10 mg once daily; 20 mg may be considered for high recurrence risk.', 'CrCl 15–49 mL/min: after initial phase, reduction from 20 to 15 mg once daily may be considered if bleeding risk outweighs recurrence risk; this is based on PK modelling.'];
    rows.push('CrCl below 15 mL/min: not recommended; 15–29 mL/min: caution.', '15 mg and 20 mg tablets must be taken with food.');
  } else return null;
  return { product, source: sources[product], rows, referenceOnly: true, actionable: false, requiresClinicianApproval: true };
}
