import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const BASE_URL = process.env.NOACARE_URL || 'http://localhost:5173';
const browser = await chromium.launch({ headless: false });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const rl = readline.createInterface({ input, output });
let passed = 0;

const logPass = (message) => {
  passed += 1;
  console.log(`PASS ${passed}: ${message}`);
};
const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const checkbox = (text) => page.locator('label').filter({ hasText: text }).locator('input[type="checkbox"]');
const statusText = () => page.locator('.md-switch-review').innerText();
const confirmations = [
  'Exact marketed product and presentation verified',
  'Current official source revision verified',
  'Clinical indication mapped to the correct source profile'
];
const candidates = [
  { drug: 'Apixaban', brand: 'Eliquis', presentation: '5 mg tablet' },
  { drug: 'Dabigatran', brand: 'Pradaxa', presentation: '150 mg capsule' },
  { drug: 'Rivaroxaban', brand: 'Xarelto', presentation: '20 mg tablet' },
  { drug: 'Edoxaban', brand: 'Savaysa', presentation: '60 mg tablet' }
];

async function waitForMedicationDetails() {
  await page.locator('#md-current-drug').waitFor({ state: 'visible', timeout: 120000 });
  assert.equal(await page.getByRole('heading', { name: 'Medication Details' }).count(), 1);
}

async function testRegion(region) {
  console.log(`\n--- Testing ${region} synthetic assessment ---`);
  await waitForMedicationDetails();
  logPass(`${region}: Medication Details screen is reachable`);

  const requiredIds = [
    '#md-current-drug', '#md-new-drug', '#md-switch-reason',
    '#md-switch-product-name', '#md-switch-product-presentation',
    '#md-last-dose-date', '#md-last-dose-time', '#md-switch-date',
    '#md-switch-time', '#md-inr', '#md-inr-date', '#md-noac-under-assessment'
  ];
  for (const selector of requiredIds) {
    assert.equal(await page.locator(selector).count(), 1, `${region}: missing ${selector}`);
  }
  logPass(`${region}: all required switching controls are present`);

  await page.locator('#md-current-drug').selectOption({ label: 'Warfarin' });
  await page.locator('#md-current-dose').fill('5 mg');
  await page.locator('#md-last-dose-date').fill(localDate());
  await page.locator('#md-last-dose-time').fill('08:00');
  await page.locator('#md-inr').fill('1.5');
  await page.locator('#md-inr-date').fill(localDate());
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await page.locator('#md-switch-reason').selectOption({ label: 'Clinical indication change' });
  await page.locator('#md-switch-date').fill(localDate());
  await page.locator('#md-switch-time').fill('12:00');

  for (const label of confirmations) {
    const control = checkbox(label);
    assert.equal(await control.count(), 1, `${region}: confirmation not found: ${label}`);
    await control.check();
  }

  for (const candidate of candidates) {
    await page.locator('#md-new-drug').selectOption({ label: candidate.drug });
    await page.locator('#md-noac-under-assessment').selectOption({ label: candidate.drug });
    const testProductName = region === 'EU' && candidate.drug === 'Edoxaban'
      ? 'Lixiana (synthetic test value)'
      : region === 'INDIA'
        ? `TEST ONLY - ${candidate.drug} (not a verified marketed brand)`
        : `${candidate.brand} (synthetic test value)`;
    await page.locator('#md-switch-product-name').fill(testProductName);
    await page.locator('#md-switch-product-presentation').fill(candidate.presentation);
    await page.waitForTimeout(300);
    const text = await statusText();

    if (region === 'USA') {
      assert.match(text, /Matched — INR criterion only/i,
        `${candidate.drug}: expected USA evidence-profile match, got: ${text}. Ensure USA and an indication were selected in the prior steps.`);
      assert.match(text, /Not a switching approval/i);
      logPass(`${region}/${candidate.drug}: INR-criterion-only profile matched; explicit non-approval warning shown`);

      for (const label of confirmations) {
        const control = checkbox(label);
        await control.uncheck();
        await page.waitForTimeout(180);
        assert.match(await statusText(), /Manual review required/i,
          `${candidate.drug}: missing confirmation '${label}' did not fail closed`);
        await control.check();
        await page.waitForTimeout(180);
      }
      logPass(`${region}/${candidate.drug}: each missing confirmation independently forces manual review`);
    } else {
      assert.match(text, /Manual review required/i,
        `${region}/${candidate.drug}: must remain manual review even with all confirmations`);
      assert.match(text, /Not a switching approval/i);
      logPass(`${region}/${candidate.drug}: remains manual review despite all three confirmations`);
    }
  }

  const finalStatus = await statusText();
  assert.match(finalStatus, /No dose, stop\/start instruction, transition time or bridging plan is generated/i);
  logPass(`${region}: UI explicitly disclaims dose, stop/start, transition-time and bridging instructions`);

  // Update 29: sensitive assessment data must never appear in Web Storage.
  const countDraftKeys = () => page.evaluate(() =>
    [sessionStorage, localStorage].flatMap(storage => Object.keys(storage))
      .filter(key => key.startsWith('noacare_assessment_draft_')).length);
  assert.equal(await countDraftKeys(), 0);
  logPass(`${region}: no assessment draft keys in browser Web Storage`);
  await page.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(await countDraftKeys(), 0);
  logPass(`${region}: no assessment draft keys after reload`);
}

try {
  console.log(`Opening ${BASE_URL}`);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  console.log('\nA separate Chromium window is open. Use a dedicated TEST account and synthetic patient data only. For each run, create a NEW synthetic assessment, choose the requested regulatory region and NVAF in the earlier steps, then navigate to Step 4: Medication Details. Do not use real patient data.');

  for (const region of ['USA', 'EU', 'INDIA']) {
    await rl.question(`\nLog in (first run only), create/open a NEW synthetic ${region} + NVAF assessment, navigate to Medication Details, then press Enter here... `);
    await testRegion(region);
    if (region !== 'INDIA') {
      console.log(`\n${region} browser checks complete. The page was reloaded; create a separate new assessment for the next region.`);
    }
  }

  console.log(`\nPHASE 10F BROWSER CHECKS: ${passed} PASSED`);
  console.log('Scope: synthetic UI/evidence-gate interaction and browser Web Storage draft absence only.');
  console.log('Not tested: backend database save/restore, clinical validity, live regulatory source currency, security certification, or production readiness.');
  console.log('No assessment was submitted.');
} catch (error) {
  console.error('\nPHASE 10F BROWSER TEST FAILED');
  console.error(error?.stack || error);
  process.exitCode = 1;
} finally {
  rl.close();
  await browser.close();
}
