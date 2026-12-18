import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const adapterUrl = new URL('./noacClinicalRuleAdapter.js', import.meta.url);
const source = await readFile(adapterUrl, 'utf8');

assert.match(
  source,
  /const childPugh\s*=\s*[\s\S]*?laboratoryVitals\?\.childPugh\?\.category[\s\S]*?laboratoryVitals\?\.childPughCategory[\s\S]*?typeof laboratoryVitals\?\.childPugh\s*===\s*'string'/,
  'Adapter must normalize supported Child-Pugh input shapes'
);

const edoxabanCall = source.match(
  /else\s+if\s*\(selectedDrug\s*===\s*'edoxaban'\)\s*\{\s*name\s*=\s*'Edoxaban';\s*raw\s*=\s*evaluateEdoxabanRules\(\{([\s\S]*?)\}\);/
);

assert.ok(edoxabanCall, 'Edoxaban rule-engine call must exist');

assert.match(
  edoxabanCall[1],
  /childPughClass\s*:\s*childPugh/,
  'Normalized Child-Pugh class must be passed to Edoxaban rules'
);

assert.match(
  edoxabanCall[1],
  /liverDisease/,
  'Liver disease must be passed to Edoxaban rules'
);

assert.match(
  edoxabanCall[1],
  /cirrhosis/,
  'Cirrhosis must be passed to Edoxaban rules'
);

console.log('PASS: Child-Pugh category normalization');
console.log('PASS: Edoxaban receives normalized Child-Pugh class');
console.log('PASS: Liver disease and cirrhosis are forwarded');
console.log('Edoxaban Child-Pugh adapter regression test passed.');
