const maxBigint = '9223372036854775807';

function isPostgresIdentity(value) {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) return false;
  if (typeof value !== 'number' && typeof value !== 'string') return false;
  const id = String(value);
  if (!/^[1-9]\d{0,18}$/.test(id)) return false;
  return id.length < maxBigint.length || id <= maxBigint;
}

function isWritableAssessmentVersion(value) {
  // Every successful write increments the signed PostgreSQL int4 version.
  return Number.isInteger(value) && value >= 1 && value < 2147483647;
}

module.exports = { isPostgresIdentity, isWritableAssessmentVersion };
