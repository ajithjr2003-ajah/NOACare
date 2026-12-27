/**
 * NOACare 1.13 — Longitudinal Assessment Trends & Follow-Up Status Helper.
 *
 * Refuses to compare measurements whose units or calculation methodologies
 * differ. Never invents clinical monitoring intervals.
 */

export const FOLLOW_UP_STATUSES = Object.freeze({
  SCHEDULED: 'SCHEDULED',
  COMPLETED: 'COMPLETED',
  OVERDUE: 'OVERDUE',
  CANCELLED: 'CANCELLED',
  RESCHEDULED: 'RESCHEDULED',
});

export function classifyFollowUpStatus({ scheduledDate, completed = false, cancelled = false, rescheduled = false, nowDate = new Date().toISOString().slice(0, 10) } = {}) {
  if (cancelled) return FOLLOW_UP_STATUSES.CANCELLED;
  if (completed) return FOLLOW_UP_STATUSES.COMPLETED;
  if (rescheduled) return FOLLOW_UP_STATUSES.RESCHEDULED;
  if (!scheduledDate || typeof scheduledDate !== 'string') return FOLLOW_UP_STATUSES.SCHEDULED;
  return scheduledDate < nowDate ? FOLLOW_UP_STATUSES.OVERDUE : FOLLOW_UP_STATUSES.SCHEDULED;
}

export function computeMeasurementTrend({ previous, current, unitPrevious, unitCurrent, methodPrevious = null, methodCurrent = null } = {}) {
  if (
    previous === null || previous === undefined || previous === '' ||
    current === null || current === undefined || current === ''
  ) {
    return { comparable: false, reason: 'MISSING_VALUE', delta: null, direction: 'UNAVAILABLE' };
  }
  const prev = Number(previous);
  const curr = Number(current);
  if (!Number.isFinite(prev) || !Number.isFinite(curr)) {
    return { comparable: false, reason: 'NON_NUMERIC_VALUE', delta: null, direction: 'UNAVAILABLE' };
  }
  if (unitPrevious !== unitCurrent) {
    return { comparable: false, reason: 'UNIT_MISMATCH', delta: null, direction: 'UNAVAILABLE' };
  }
  if ((methodPrevious || methodCurrent) && methodPrevious !== methodCurrent) {
    return { comparable: false, reason: 'METHODOLOGY_MISMATCH', delta: null, direction: 'UNAVAILABLE' };
  }
  const delta = Number((curr - prev).toFixed(2));
  const direction = delta > 0 ? 'INCREASED' : delta < 0 ? 'DECREASED' : 'UNCHANGED';
  return { comparable: true, reason: null, delta, direction, unit: unitCurrent };
}

export function buildLongitudinalTimeline(assessments = []) {
  const valid = (Array.isArray(assessments) ? assessments : [])
    .filter((a) => a && typeof a === 'object' && a.date)
    .slice()
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));

  return valid.map((entry, idx) => {
    const prev = idx > 0 ? valid[idx - 1] : null;
    return {
      id: entry.id || `entry-${idx + 1}`,
      date: entry.date,
      indication: entry.indication || 'UNSPECIFIED',
      engineVersion: entry.engineVersion || 'UNKNOWN',
      crclMlMin: entry.crclMlMin ?? null,
      crclTrend: prev
        ? computeMeasurementTrend({
            previous: prev.crclMlMin,
            current: entry.crclMlMin,
            unitPrevious: 'mL/min',
            unitCurrent: 'mL/min',
            methodPrevious: prev.crclMethod || 'Cockcroft-Gault',
            methodCurrent: entry.crclMethod || 'Cockcroft-Gault',
          })
        : { comparable: false, reason: 'BASELINE_ENTRY', delta: null, direction: 'BASELINE' },
      weightTrend: prev
        ? computeMeasurementTrend({
            previous: prev.weightKg,
            current: entry.weightKg,
            unitPrevious: 'kg',
            unitCurrent: 'kg',
          })
        : { comparable: false, reason: 'BASELINE_ENTRY', delta: null, direction: 'BASELINE' },
    };
  });
}
