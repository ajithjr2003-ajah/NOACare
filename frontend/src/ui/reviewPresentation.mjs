// Display only. Never feed rounded values or labels to a clinical rule.
export function displayCrCl(value) {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return 'Not available';
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? `${n.toFixed(1)} mL/min` : 'Not available';
}
const LABELS = Object.freeze({NOT_DOCUMENTED:'Not documented', NOT_ASSESSED:'Not assessed', UNKNOWN:'Unknown', MANUAL_REVIEW_REQUIRED:'Manual review required', REVIEW_REQUIRED:'Review required', NOT_REQUESTED:'Not requested', INCOMPLETE:'Incomplete'});
export function displayStatus(value) { return typeof value === 'string' && Object.hasOwn(LABELS,value) ? LABELS[value] : value; }
export function isRecordedLabRows(rows) { return Array.isArray(rows) && rows.length > 0 && rows.every(r => r && typeof r === 'object' && typeof r.name === 'string' && Object.hasOwn(r,'value') && typeof r.unit === 'string' && typeof r.status === 'string' && typeof r.range === 'string' && typeof r.detail === 'string'); }
