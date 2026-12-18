import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import chromiumBinary from '@sparticuz/chromium';

const browser = await chromium.launch({
  executablePath: await chromiumBinary.executablePath(), args: chromiumBinary.args, headless: true
});
try {
  for (const width of [390, 768, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:5192/.pilot-fixture.html');
    const product = page.getByRole('checkbox', { name: /I verified the exact Pfizer India Eliquis pack/ });
    await product.waitFor();
    assert.equal(await product.isChecked(), false);
    await product.check();
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate?.dose === '5 mg');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto('http://127.0.0.1:5192/.pilot-fixture.html?switching');
    const date = await page.evaluate(() => window.nextDate);
    await page.getByLabel('Next source dose date').fill(date);
    await page.getByLabel('Next source dose time').fill('12:00');
    await page.getByRole('checkbox', { name: /I verified the last administration/ }).check();
    await page.waitForFunction(() => window.result?.switchingReview?.ruleCode === 'EU_LIXIANA_NEXT_DOSE_MET');
    assert.equal(await page.evaluate(() => window.result.switchingReview.actionable), false);
    await page.getByLabel('Next source dose time').fill('12:01');
    await page.waitForFunction(() => window.result?.switchingReview?.status === 'MANUAL_REVIEW_REQUIRED');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto('http://127.0.0.1:5192/.pilot-fixture.html?adjustment');
    const adjustment = page.getByRole('checkbox', { name: /prescriber confirmed that 5 mg twice daily/ });
    await adjustment.waitFor();
    assert.equal(await adjustment.isChecked(), false);
    await adjustment.check();
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate?.dose === '2.5 mg');
    await page.locator('#md-current-drug').selectOption('Warfarin');
    await page.waitForFunction(()=> window.result.currentDose==='' && window.result.currentFrequency==='');
    assert.equal(await page.locator('#md-current-frequency').inputValue(),'');
    console.log('PASS previous exposure cleared', width);
    await page.goto('http://127.0.0.1:5192/.pilot-fixture.html?adjustment');
    await adjustment.check();
    await adjustment.uncheck();
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate === null);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto('http://127.0.0.1:5192/.pilot-fixture.html?edoxaban');
    const pgp = page.getByRole('checkbox', { name: /I verified the exact regional edoxaban product/ });
    await pgp.check();
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate?.dose === '30 mg');
    assert.equal(await page.evaluate(() => window.result.interactionReview.alerts[0].labelDisposition), 'LABEL_EDOXABAN_FIXED_REDUCTION');
    await pgp.uncheck();
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate === null);
    await page.goto('http://127.0.0.1:5192/.pilot-fixture.html?edoxaban&digoxin');
    await page.waitForFunction(()=>window.result?.doseCandidateReview?.candidate?.dose==='60 mg',null,{timeout:6000});
    assert.equal(await page.evaluate(()=>window.result.interactionReview.alerts[0].code),'LIXIANA_LABEL_STUDIED_CO_MEDICINE');
    console.log('PASS oral digoxin Lixiana 60mg',width);
    for (const region of ['eu','usa']) {
      await page.goto('http://127.0.0.1:5192/.pilot-fixture.html?edoxaban&unchanged&'+region);
      await pgp.check();
      await page.waitForFunction(()=>window.result?.doseCandidateReview?.candidate?.dose==='60 mg',null,{timeout:4000});
      assert.equal(await page.evaluate(()=>window.result.interactionReview.alerts[0].labelDisposition),'EDOXABAN_NO_EXTRA_REDUCTION');
      await pgp.uncheck();
      await page.waitForFunction(()=>window.result?.doseCandidateReview?.candidate===null);
      console.log('PASS',region,width,'confirmed oral verapamil, 60 mg, hold after reset');
    }
    await page.goto('http://127.0.0.1:5192/.pilot-fixture.html?warfarin');
    const previous = await page.evaluate(() => window.previousDate);
    await page.getByLabel('Next scheduled source dose', { exact: true }).fill(date + 'T12:00');
    await page.getByLabel('Proposed source discontinuation', { exact: true }).fill(date + 'T12:00');
    await page.getByLabel('Pre-dose INR collection date and time', { exact: true }).fill(previous + 'T23:00');
    await page.getByLabel('Measured pre-dose INR', { exact: true }).fill('2.0');
    const plan = page.getByRole('checkbox', { name: /I verified the administration record/ });
    await plan.check();
    await page.waitForFunction(() => window.result?.switchingReview?.ruleCode === 'EU_ELIQUIS_TO_VKA_INR_MET');
    assert.equal(await page.evaluate(() => window.result.switchingReview.status), 'MANUAL_REVIEW_REQUIRED');
    await page.locator('a[href*="eliquis-epar-product-information"]').first().waitFor();
    await page.getByLabel('Measured pre-dose INR', { exact: true }).fill('1.99');
    assert.equal(await plan.isChecked(), false);
    await plan.check();
    await page.waitForFunction(() => window.result?.switchingReview?.status === 'BLOCK_AND_CLINICIAN_REVIEW');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto('http://127.0.0.1:5192/.pilot-fixture.html?oral-overlap');
    await page.getByLabel('Submitted transition approach').selectOption('oral');
    await page.getByLabel('Reduced edoxaban start').fill(date + 'T12:00');
    await page.getByLabel('Submitted daily edoxaban dose (mg)').fill('30');
    await page.getByLabel('Confirmed once-daily overlap schedule').selectOption('true');
    await page.getByLabel('Verified the regional pre-dose INR monitoring plan').selectOption('true');
    await page.getByLabel('Warfarin loading dose planned').selectOption('false');
    await plan.check();
    await page.waitForFunction(() => window.result?.switchingReview?.ruleCode === 'EU_LIXIANA_TO_VKA_BRIDGE_MET');
    assert.equal(await page.evaluate(() => window.result.switchingReview.status), 'MANUAL_REVIEW_REQUIRED');
    await page.getByLabel('Submitted daily edoxaban dose (mg)').fill('15');
    assert.equal(await plan.isChecked(), false);
    await plan.check();
    await page.waitForFunction(() => window.result?.switchingReview?.status === 'BLOCK_AND_CLINICIAN_REVIEW');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(`PASS Chromium ${width}px India oral co-medication candidate and EU LMWH chronology confirmation/reset USA DDI attestation/reset, EU Edoxaban adjustment and Warfarin overlap checks including submitted oral Lixiana`);
    await page.close();
  }
} finally {
  await browser.close();
}
