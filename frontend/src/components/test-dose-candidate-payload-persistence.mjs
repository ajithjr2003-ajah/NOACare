import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(here, 'MedicationDetails.jsx'), 'utf8');
const start = source.indexOf('const medicationData = {');
assert.notEqual(start, -1, 'Step 4 continuation payload must exist');
const end = source.indexOf('if (typeof onNext', start);
assert.notEqual(end, -1, 'Step 4 continuation must pass its payload to onNext');
const payload = source.slice(start, end);
assert.match(payload, /interactionReview:\s*interactionReviewRef\.current/);
assert.match(payload, /additionalClinicalRuleReview:\s*additionalClinicalRuleReviewRef\.current/);
assert.match(payload, /doseCandidateReview:\s*doseCandidateReviewRef\.current/,
  'Unified dose-candidate result must be included in the Step 4 -> Step 5 payload');
console.log('PASS: Step 4 -> Step 5 payload persists interaction, drug-specific rule, and unified dose-candidate results.');
