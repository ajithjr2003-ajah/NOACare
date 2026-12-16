const test = require('node:test');
const assert = require('node:assert/strict');
const { isPostgresIdentity, isWritableAssessmentVersion } = require('../validation/postgresIdentifiers');

test('Postgres identity accepts positive canonical decimal strings through int8 max', () => {
  for (const value of ['1', '9007199254740993', '9223372036854775807', 1]) assert.equal(isPostgresIdentity(value), true);
  for (const value of ['9223372036854775808', '09223372036854775807', '0', '12.3', '', -1, Number.MAX_SAFE_INTEGER + 1, {}]) {
    assert.equal(isPostgresIdentity(value), false);
  }
});

test('writable versions leave room for the int4 increment', () => {
  for (const value of [1, 2147483646]) assert.equal(isWritableAssessmentVersion(value), true);
  for (const value of [0, 1.5, '1', 2147483647, 2147483648]) assert.equal(isWritableAssessmentVersion(value), false);
});
