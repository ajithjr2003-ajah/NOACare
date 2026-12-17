// Display the exact product observation, without converting PK ratios to dosing.
export default function IndiaProductDdiEvidence110({ evidence }) {
  if (evidence?.version !== 'INDIA-PRODUCT-DDI-110' || evidence.referenceOnly !== true || evidence.actionable !== false || !Array.isArray(evidence.observations)) return null;
  const source = evidence.source;
  if (!source || !(typeof source.url === 'string' && /^https:\/\/(?:labeling\.pfizer\.com|(?:www\.)?abbottsmartpack\.in|www\.zuventus\.com|www\.torrentpharma\.com|www\.sanofi\.com)\//.test(source.url) || source.type === 'SUPPLIED_PI' && source.url === null && ['e7b01d72cdb5441ecd8bb6041b765ebfe76dd6fbeb342b227864fe68d26c3cb8','ee0131b0a3b72adf29b58d33841e69a427abeeb43b073ff1143c0491d27ee671'].includes(source.sha256)) || typeof evidence.disposition !== 'string' || typeof evidence.detail !== 'string' || !['document','section','revision'].every(key => typeof source[key] === 'string') || !evidence.observations.every(item => item && typeof item.context === 'string' && typeof item.direction === 'string')) return null;
  const ratio = value => typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(2)}×` : 'Not encoded';
  return <div className="md-screening-disclaimer">
    <p><strong>Indian product documentary finding — {evidence.disposition.replaceAll('_', ' ')}</strong></p>
    <p>{evidence.detail}</p>
    {evidence.observations.map((item, index) => <p key={index}>
      {item.direction === 'NOAC_ON_CO_MEDICINE' ? 'NOAC effect on co-medication' : 'Co-medication effect on NOAC'}: AUC {ratio(item.aucRatio)}; Cmax {ratio(item.cmaxRatio)}. {item.context}
    </p>)}
    <p>{source.url ? <a href={source.url} target="_blank" rel="noopener noreferrer">{source.document} §{source.section}</a> : <span>{source.document} §{source.section} · Supplied insert (SHA-256 {source.sha256.slice(0,12)}…)</span>} · {evidence.source.revision}. Study observations only; not patient exposure estimates, clinical clearance or dose instructions.</p>
  </div>;
}
