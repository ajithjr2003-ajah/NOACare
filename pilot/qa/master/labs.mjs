import {chromium} from 'playwright-core';
import binary from '@sparticuz/chromium';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args});
try{
 for (const width of [390,768,1024,1440]){
  const page=await browser.newPage({viewport:{width,height:860}});
  page.setDefaultTimeout(5000);
  await page.goto('http://127.0.0.1:5193/.pilot-fixture.html');
  const unit=page.getByLabel(/Serum creatinine unit/);
  assert.equal(await unit.inputValue(),'µmol/L');
  await unit.focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.name),'serumCreatinine');
  await page.getByRole('status').getByText('50.0 mL/min').waitFor();
  await unit.selectOption('mg/dL');
  const input=page.locator('[name=serumCreatinine]');
  assert.equal(await input.inputValue(),'');
  await page.getByRole('status').getByText('Not available').waitFor();
  await input.fill('1.50001');
  await page.locator('.lv-next-button').click();
  const payload=await page.evaluate(()=>window.payload);
  assert.equal(payload.renalSpecialistReviewStatus,'NOT_DOCUMENTED');
  assert.ok(payload.crcl<50);
  assert.equal(payload.serumCreatinineUnit,'mg/dL');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('PASS Step 3 keyboard, accessible status, form width, unit reset and full precision',width,payload.crcl);
  await page.close();
 }
}finally{await browser.close();}
