import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import chromiumBinary from '@sparticuz/chromium';

const browser = await chromium.launch({
  executablePath: await chromiumBinary.executablePath(), args: chromiumBinary.args, headless: true
});
try {
  for (const width of [390, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:5177/.pilot-fixture.html');
    const product = page.getByRole('checkbox', { name: /I verified the exact Pfizer India Eliquis pack/ });
    await product.waitFor();
    assert.equal(await product.isChecked(), false);
    await product.check();
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate?.dose === '5 mg');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto('http://127.0.0.1:5177/.pilot-fixture.html?switching');
    const date = await page.evaluate(() => window.nextDate);
    await page.getByLabel('Next source dose date').fill(date);
    await page.getByLabel('Next source dose time').fill('12:00');
    await page.getByRole('checkbox', { name: /I verified the last administration/ }).check();
    await page.waitForFunction(() => window.result?.switchingReview?.ruleCode === 'EU_LIXIANA_NEXT_DOSE_MET');
    assert.equal(await page.evaluate(() => window.result.switchingReview.actionable), false);
    await page.getByLabel('Next source dose time').fill('12:01');
    await page.waitForFunction(() => window.result?.switchingReview?.status === 'MANUAL_REVIEW_REQUIRED');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.goto('http://127.0.0.1:5177/.pilot-fixture.html?adjustment');
    const adjustment = page.getByRole('checkbox', { name: /prescriber confirmed that 5 mg twice daily/ });
    await adjustment.waitFor();
    assert.equal(await adjustment.isChecked(), false);
    await adjustment.check();
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate?.dose === '2.5 mg');
    await adjustment.uncheck();
    await page.waitForFunction(() => window.result?.doseCandidateReview?.candidate === null);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log(`PASS Chromium ${width}px India oral co-medication candidate and EU LMWH chronology confirmation/reset and USA DDI attestation/reset`);
    await page.close();
  }
} finally {
  await browser.close();
}
