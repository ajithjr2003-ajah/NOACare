import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import binary from '@sparticuz/chromium';
const browser = await chromium.launch({ executablePath: await binary.executablePath(), args: binary.args });
try {
  for (const [region, mode, indication, dose] of [
    ['USA','medical','Medical illness prophylaxis','10 mg'],
    ['USA','vascular','Coronary artery disease','2.5 mg'],
    ['USA','vascular','Peripheral artery disease','2.5 mg'],
    ['EU','vascular','Coronary artery disease','2.5 mg'],
    ['EU','vascular','Peripheral artery disease','2.5 mg'],
    ['EU','renal','DVT','20 mg'], ['INDIA','renal','DVT','20 mg']
  ]) {
    const page = await browser.newPage({ viewport: { width: 980, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:5177/.pilot-fixture.html?region=${region}&mode=${mode}`);
    const choose = async (label, value) => {
      const box = page.getByText(label, { exact: true }).locator('..').locator('select');
      await box.selectOption(value);
    };
    if (mode !== 'renal') {
      await page.getByRole('button', { name: new RegExp(indication) }).click();
      if (mode === 'medical') {
        for (const l of ['Admitted for an acute medical illness','Moderate or severe restricted mobility','Additional VTE risk factors confirmed',
          'Prescriber confirmed the patient is not at high risk of bleeding',
          'Current initiation is in hospital, or an inpatient start is verified',
          'Stable renal function without dialysis verified; surveillance plan reviewed']) await choose(l,'Yes');
        for (const l of ['Bronchiectasis, pulmonary cavitation, or pulmonary haemorrhage','Active cancer undergoing acute in-hospital cancer treatment',
          'Dual antiplatelet treatment','Active gastroduodenal ulcer','Bleeding in the last three months']) await choose(l,'No');
        await page.getByLabel('Confirmed prophylaxis day from inpatient initiation').fill('1');
        await page.getByLabel('Prescriber-planned total course in days').fill('31');
      } else {
        for (const l of ['Confirmed CAD or symptomatic PAD and exact local Xarelto product',
          'Prescriber confirmed ischemic benefit, bleeding-risk suitability and ongoing review',
          'Prior haemorrhagic or lacunar stroke and stroke in the past month excluded']) await choose(l,'Yes');
        if (indication.startsWith('Peripheral')) await choose('Recent lower-limb revascularisation for symptomatic PAD','No');
      }
      await page.getByRole('button',{ name:'Open dosing assessment' }).click();
    } else {
      if (region === 'INDIA') await page.getByRole('checkbox',{ name:/verified the exact Abbott Rivaxa pack/ }).check();
      await page.getByRole('checkbox',{ name:/verified the regional product, stable renal function/ }).check();
      await page.getByRole('checkbox',{ name:/selected standard 20 mg continuation/ }).check();
    }
    await page.waitForFunction(expected => window.result?.doseCandidateReview?.candidate?.dose === expected, dose, { timeout: 7000 });
    assert.deepEqual(errors, []);
    console.log(`PASS ${region} ${indication} ${dose}`);
    await page.close();
  }
} finally { await browser.close(); }
