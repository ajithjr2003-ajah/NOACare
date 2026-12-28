import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDIA_INDICATIONS, filterIndiaIndications, indiaIndicationAllowed } from '../components/indiaIndicationScope.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('NOACare 1.27 active Indian scope contains exactly 4 indications without LVT', () => {
  assert.deepEqual([...INDIA_INDICATIONS], ['NVAF', 'DVT', 'PE', 'EXTENDED_VTE']);
  assert.equal(INDIA_INDICATIONS.length, 4);
  assert.equal(indiaIndicationAllowed('India', 'LVT'), false);
  assert.equal(indiaIndicationAllowed('India', 'NVAF'), true);
  assert.equal(indiaIndicationAllowed('India', 'DVT'), true);
  assert.equal(indiaIndicationAllowed('India', 'PE'), true);
  assert.equal(indiaIndicationAllowed('India', 'EXTENDED_VTE'), true);
  assert.deepEqual(
    filterIndiaIndications('India', [
      { value: 'NVAF' },
      { value: 'DVT' },
      { value: 'PE' },
      { value: 'EXTENDED_VTE' },
      { value: 'LVT' },
    ]).map((x) => x.value),
    ['NVAF', 'DVT', 'PE', 'EXTENDED_VTE']
  );
});

test('NOACare 1.27 OfflineWorkspacePanel removes LVT option from indication selector', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../components/OfflineWorkspacePanel.jsx'), 'utf8');
  assert.doesNotMatch(src, /<option value="LVT">LVT<\/option>/);
  assert.match(src, /<option value="NVAF">NVAF<\/option>/);
  assert.match(src, /<option value="DVT">DVT<\/option>/);
  assert.match(src, /<option value="PE">PE<\/option>/);
  assert.match(src, /<option value="EXTENDED_VTE">EXTENDED_VTE<\/option>/);
});
