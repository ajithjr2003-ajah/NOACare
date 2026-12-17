import test from 'node:test';
import assert from 'node:assert/strict';
import matrix from '../clinicalRules/switching-label-evidence-matrix.json' with { type: 'json' };
import { evaluateAnticoagulantSwitch } from './anticoagulantSwitchRules.js';
import { resolveSwitchingSourceProfile } from './switchingSourceProfileGate.js';

function withTimezone(zone, callback) {
  const original = process.env.TZ;
  process.env.TZ = zone;
  try {
    callback();
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
}

const timeline = {
  region: 'EU', indication: 'NVAF', age: 68, currentAnticoagulant: 'LMWH', newAnticoagulant: 'Rivaroxaban',
  productName: 'Xarelto', productPresentation: '20 mg tablet', productIdentityVerified: true,
  sourceRevisionVerified: true, indicationMappingVerified: true, confirmedSourceSchedule: true
};

function review(fields) {
  const input = { ...timeline, ...fields };
  return evaluateAnticoagulantSwitch({ ...input, sourceProfile: resolveSwitchingSourceProfile(input, matrix) });
}

test('a repeated last-administration time prevents a scheduled-dose criterion conclusion', () => {
  // Berlin repeated 02:00–02:59 on 25 October 2026. Tomorrow's scheduled dose
  // has an unambiguous local time and cannot resolve which dose instant occurred.
  withTimezone('Europe/Berlin', () => {
    const inputs = {
      lastDoseDate: '2026-10-25', lastDoseTime: '02:30', now: '2026-10-25T19:00:00Z',
      nextDoseDate: '2026-10-26', nextDoseTime: '02:30', switchDate: '2026-10-26', switchTime: '02:30'
    };
    assert.equal(review(inputs).status, 'MANUAL_REVIEW_REQUIRED');
    assert.equal(review({ ...inputs, lastDoseTime: '03:30' }).status, 'MANUAL_REVIEW_REQUIRED');
    assert.equal(review({ ...inputs, lastDoseTime: '08:30' }).ruleCode, 'EU_TO_XARELTO_LMWH_MET');
  });
});

test('a half-hour rollback cannot silently verify follow-up chronology', () => {
  // Lord Howe repeated 01:30–01:59 on 5 April 2026.
  withTimezone('Australia/Lord_Howe', () => {
    const inputs = {
      lastDoseDate: '2026-04-02', lastDoseTime: '09:00', now: '2026-04-02T22:00:00Z',
      nextDoseDate: '2026-04-03', nextDoseTime: '09:00', switchDate: '2026-04-03', switchTime: '09:00',
      followUpDate: '2026-04-05', followUpTime: '01:45'
    };
    const ambiguous = review(inputs);
    assert.equal(ambiguous.ruleCode, 'EU_TO_XARELTO_LMWH_MET');
    assert.equal(ambiguous.followUpChronologyVerified, false);
    assert.equal(review({ ...inputs, followUpTime: '02:00' }).followUpChronologyVerified, false);
    assert.equal(review({ ...inputs, followUpDate: '2026-04-04', followUpTime: '09:00' }).followUpChronologyVerified, true);
  });
});
