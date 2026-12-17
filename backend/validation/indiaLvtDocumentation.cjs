"use strict";
// Indian LVT documentation gate; no treatment or imaging recommendation.
const fields = ['lvtCause','imagingMethod','imagingDate','lvef','thrombusLocation','thrombusMorphology','previousEmbolism','followUpImaging','followUpImagingDate'];
function indiaDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  return ['year','month','day'].map(key => parts.find(part => part.type === key).value).join('-');
}
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value+'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}
function validLvef(value) {
  return (typeof value === 'number' || (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()))) && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 100;
}
function lvtDocumentationIssues(data, today = indiaDate()) {
  const d = data || {}, issues = [];
  if (!validDate(today)) return ['Invalid assessment date.'];
  if (!['Post-MI','Cardiomyopathy','Dilated cardiomyopathy','Other'].includes(d.lvtCause)) issues.push('Record the underlying cardiac condition.');
  if (!['Echocardiography','Cardiac MRI','Cardiac CT'].includes(d.imagingMethod)) issues.push('Record the imaging modality.');
  if (!validDate(d.imagingDate) || d.imagingDate > today) issues.push('Record a valid imaging date, not in the future.');
  if (!validLvef(d.lvef)) issues.push('Record a valid LVEF from 0 to 100%.');
  if (!['Apical','Mural','Other'].includes(d.thrombusLocation) || !['Laminated','Protruding','Mobile'].includes(d.thrombusMorphology)) issues.push('Record thrombus location and morphology.');
  if (!['Yes','No'].includes(d.previousEmbolism)) issues.push('Record prior systemic embolism status.');
  if (!['Yes','No'].includes(d.followUpImaging)) issues.push('Record follow-up imaging status.');
  if (d.followUpImaging === 'Yes' && (!validDate(d.followUpImagingDate) || d.followUpImagingDate < today || d.followUpImagingDate < d.imagingDate)) issues.push('Record a valid planned follow-up date, today or later.');
  if (d.followUpImaging === 'No' && d.followUpImagingDate != null && d.followUpImagingDate !== '') issues.push('Clear the conflicting planned follow-up date.');
  if (d.indiaLvtImagingConfirmed !== true) issues.push('Confirm the imaging report and clinical fields explicitly.');
  return issues;
}
function lvtEdit(data, name, value) {
  const result = {...data, [name]:value};
  if (fields.includes(name) || name === 'indication') result.indiaLvtImagingConfirmed = false;
  if (name === 'followUpImaging' && value !== 'Yes') result.followUpImagingDate = '';
  return result;
}
module.exports = { indiaDate, lvtDocumentationIssues, lvtEdit };
