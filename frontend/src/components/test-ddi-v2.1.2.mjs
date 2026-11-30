import assert from 'node:assert/strict';
import { mergeNoacAlerts } from './medicationInteractionChecker.js';

const general = [{ severity: 'review', title: 'Rivaroxaban – strong P-gp/CYP inducer', medicine: 'rifampicin', code: 'RIFAMPICIN_DDI', explanation: 'Exposure may fall.', action: 'Review.' }];
const regional = [{ severity: 'BLOCK', title: 'Strong Inducer', medicine: 'rifampicin', code: 'STRONG_INDUCER', message: 'Avoid combination.' }];
const merged = mergeNoacAlerts(general, regional, [{ name: 'rifampicin' }]);
assert.equal(merged.length, 1, 'same medicine/mechanism should consolidate');
assert.equal(merged[0].severity, 'high', 'BLOCK must map to high-priority display');
assert.equal(merged[0].clinicalSeverity, 'BLOCK', 'original BLOCK severity must be retained');
assert.equal(merged[0].sources.length, 2, 'both source rules must be retained');
assert.ok(Array.isArray(merged[0].evidenceRefs), 'evidence metadata remains available internally');

const review = mergeNoacAlerts([{ severity: 'review', title: 'Review', medicine: 'drug A', code: 'A' }], [], []);
assert.equal(review[0].severity, 'warning');
const info = mergeNoacAlerts([{ severity: 'info', title: 'Info', medicine: 'drug B', code: 'B' }], [], []);
assert.equal(info[0].severity, 'review');
console.log('DDI v2.1.2 regression tests passed: 7 assertions.');
