import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import binary from '@sparticuz/chromium';
const browser = await chromium.launch({ executablePath: await binary.executablePath(),args:binary.args });
try {
  for (const [region, width, scenario] of [
    ['USA',390,'dialysis'],['EU',1040,'dialysis'],['INDIA',390,'dialysis'],
    ['USA',1040,'stable'],['EU',390,'duplicate']
  ]) {
    const page=await browser.newPage({viewport:{width,height:900}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`http://127.0.0.1:5177/.pilot-fixture.html?region=${region}&scenario=${scenario}`);
    await page.getByLabel('Renal replacement therapy').selectOption(scenario==='dialysis'?'INTERMITTENT_HEMODIALYSIS':'NONE');
    await page.getByLabel('Renal function stability').selectOption('STABLE');
    if(scenario==='dialysis') await page.getByLabel('Specialist renal plan').selectOption('REVIEW_DOCUMENTED');
    await page.getByRole('button',{name:/continue|next/i}).last().click();
    if (region==='INDIA') await page.getByRole('checkbox',{name:/verified the exact Pfizer India Eliquis pack/}).check();
    await page.waitForFunction(()=>window.result?.doseCandidateReview);
    const {candidate,flags}=await page.evaluate(()=>window.result.doseCandidateReview);
    if(scenario==='stable') assert.equal(candidate?.dose,'5 mg');
    else {
      assert.equal(candidate,null);
      if(scenario==='dialysis') assert.ok(flags.some(f=>f.code==='ADVANCED_RENAL_SPECIALIST_REVIEW'));
      if(scenario==='duplicate') assert.ok(flags.some(f=>/DUPLICATE/i.test(f.code)));
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log(`PASS ${region} ${width}px ${scenario}`);
    await page.close();
  }
} finally {await browser.close();}
