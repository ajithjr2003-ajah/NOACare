import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeNoacAlerts } from './medicationInteractionChecker.js';
for (const [clinicalSeverity,severity] of [['BLOCK','info'],['INFO','block'],['CRITICAL','warning']]) test('preserve stronger '+clinicalSeverity+'/'+severity,()=>{const [a]=mergeNoacAlerts([{medicine:'aspirin',clinicalSeverity,severity}]);assert.equal(a.severity,'high');assert.ok(['BLOCK','CRITICAL'].includes(a.clinicalSeverity));});
