/**
 * NOACare 1.16 — Pure Descriptive Analytics, Date-Range Filtering,
 * Secure Report Filename & Historical Snapshot Integrity Helpers.
 *
 * Strictly descriptive over authorized records — never fabricates metrics,
 * never double-counts patients vs. assessments, and never treats assessment
 * counts as clinical treatment outcomes.
 */

export const DATE_RANGE_PRESETS = Object.freeze({
  ALL: 'all',
  LAST_7_DAYS: '7d',
  LAST_30_DAYS: '30d',
  LAST_90_DAYS: '90d',
  CUSTOM: 'custom',
});

function toIsoDate(value) {
  if (!value) return null;
  const s = String(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function shiftDays(isoDate, deltaDays) {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function resolveDateRange({ preset = DATE_RANGE_PRESETS.ALL, startDate = null, endDate = null, nowDate = new Date().toISOString().slice(0, 10) } = {}) {
  const today = toIsoDate(nowDate) || new Date().toISOString().slice(0, 10);
  if (preset === DATE_RANGE_PRESETS.LAST_7_DAYS) return { start: shiftDays(today, -6), end: today };
  if (preset === DATE_RANGE_PRESETS.LAST_30_DAYS) return { start: shiftDays(today, -29), end: today };
  if (preset === DATE_RANGE_PRESETS.LAST_90_DAYS) return { start: shiftDays(today, -89), end: today };
  if (preset === DATE_RANGE_PRESETS.CUSTOM) return { start: toIsoDate(startDate), end: toIsoDate(endDate) };
  return { start: null, end: null };
}

export function filterAssessments(records = [], filters = {}) {
  const list = Array.isArray(records) ? records : [];
  const { start, end } = resolveDateRange(filters);
  const drug = filters.drug ? String(filters.drug).trim().toLowerCase() : null;
  const indication = filters.indication ? String(filters.indication).trim().toUpperCase() : null;
  const status = filters.status ? String(filters.status).trim().toUpperCase() : null;
  const patientId = filters.patientId ? String(filters.patientId).trim() : null;

  return list.filter((r) => {
    if (!r || typeof r !== 'object') return false;
    const d = toIsoDate(r.date || r.updatedAt || r.createdAt);
    if (start && (!d || d < start)) return false;
    if (end && (!d || d > end)) return false;
    if (drug && String(r.anticoagulant || r.drug || '').trim().toLowerCase() !== drug) return false;
    if (indication && String(r.indication || '').trim().toUpperCase() !== indication) return false;
    if (status && String(r.status || '').trim().toUpperCase() !== status) return false;
    if (patientId && String(r.patientId || '').trim() !== patientId) return false;
    return true;
  });
}

export function computeDescriptiveAnalytics(records = [], filters = {}) {
  const filtered = filterAssessments(records, filters);
  const distinctPatients = new Set();
  const byAnticoagulant = {};
  const byIndication = {};
  const byStatus = {};
  let completedAssessments = 0;
  let draftAssessments = 0;
  let reviewRequiredAssessments = 0;

  for (const r of filtered) {
    if (r.patientId !== undefined && r.patientId !== null && String(r.patientId).trim() !== '') {
      distinctPatients.add(String(r.patientId).trim());
    }
    const st = String(r.status || 'UNKNOWN').trim().toUpperCase();
    byStatus[st] = (byStatus[st] || 0) + 1;
    if (st === 'COMPLETED' || st === 'FINALIZED') completedAssessments += 1;
    if (st === 'DRAFT' || st === 'IN_PROGRESS') draftAssessments += 1;
    if (st.includes('REVIEW')) reviewRequiredAssessments += 1;

    const ac = String(r.anticoagulant || r.drug || 'UNSPECIFIED').trim();
    byAnticoagulant[ac] = (byAnticoagulant[ac] || 0) + 1;

    const ind = String(r.indication || 'UNSPECIFIED').trim().toUpperCase();
    byIndication[ind] = (byIndication[ind] || 0) + 1;
  }

  return {
    metricBasis: 'DESCRIPTIVE_ASSESSMENT_COUNTS_NOT_CLINICAL_OUTCOMES',
    totalAssessments: filtered.length,
    distinctPatients: distinctPatients.size,
    completedAssessments,
    draftAssessments,
    reviewRequiredAssessments,
    byAnticoagulant,
    byIndication,
    byStatus,
  };
}

export function sanitizeReportFilename(label = 'noacare-report', ext = 'pdf') {
  const safeExt = String(ext || 'pdf').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'pdf';
  const base = String(label || 'noacare-report')
    .replace(/\.\./g, '')
    .replace(/[\\/:*?"<>|\u0000-\u001F]+/g, '-')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'noacare-report';
  return `${base}.${safeExt}`;
}

export function verifyHistoricalSnapshotIntegrity(snapshot = {}) {
  const missing = [];
  if (!snapshot || typeof snapshot !== 'object') {
    return { valid: false, missing: ['snapshot'] };
  }
  if (!snapshot.assessmentId) missing.push('assessmentId');
  if (snapshot.version === undefined || snapshot.version === null) missing.push('version');
  if (!snapshot.engineVersion) missing.push('engineVersion');
  if (!snapshot.inputDigest) missing.push('inputDigest');
  if (!snapshot.timestamp) missing.push('timestamp');
  return { valid: missing.length === 0, missing };
}
