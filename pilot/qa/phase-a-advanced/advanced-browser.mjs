import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import binary from '@sparticuz/chromium';
const browser = await chromium.launch({ executablePath: await binary.executablePath(), args: binary.args });
try {
  for (const [region, mode, dose] of [
    ['EU','cardio','5 mg'],['INDIA','cardio','5 mg'],['EU','acs','2.5 mg'],['EU','acs-dual','2.5 mg'],
    ['EU','pradaxa','75 mg'],['EU','lixiana','60 mg']
  ]) {
    const page = await browser.newPage({ viewport: { width: 1040, height: 900 } });
    const errors=[];
    page.on('pageerror', error=>errors.push(error.message));
    await page.goto(`http://127.0.0.1:5177/.pilot-fixture.html?region=${region}&mode=${mode}`);
    const yes=label=>page.getByLabel(label,{exact:true}).selectOption('Yes');
    if (mode==='cardio') {
      await yes('Assess an Eliquis cardioversion initiation plan');
      for(const label of ['Anticoagulant history and absence of overlapping treatment verified',
        'Prescriber verified adherence or documented a supervised first-dose plan',
        'TEE or cardiac CT reviewed; left atrial and appendage thrombus excluded',
        'Procedure timing, guideline eligibility and planned dose history reviewed',
        'Post-procedure anticoagulation and stroke-risk follow-up documented']) await yes(label);
      await page.getByLabel('Verified prescriber-selected initiation strategy').selectOption('FIVE_DOSES');
      await page.getByLabel('Verified hours from first dose to planned procedure').fill('60');
      await page.getByLabel('Verified pre-procedure dose count, or zero before first loading dose').fill('5');
    } else if(mode.startsWith('acs')){
      await page.getByRole('button',{name:/Acute coronary syndrome/}).click();
      for(const label of ['Prescriber verified ACS with elevated cardiac biomarkers',
        'ACS stabilized and relevant procedures and haemostasis reviewed',
        'At planned parenteral anticoagulation discontinuation with no overlap verified',
        'Prior stroke and TIA excluded','Prescriber confirmed ischemic benefit, bleeding-risk suitability and ongoing review']) await yes(label);
      await page.getByLabel('Verified hours since hospital admission').fill('24');
      if(mode==='acs-dual') await yes('Prescriber selected and reviewed aspirin plus oral clopidogrel 75 mg once daily');
    } else if(mode==='lixiana'){
      await yes('Prescriber classified creatinine clearance as high for this EMA Lixiana assessment');
      await yes('Verified Lixiana product and prescriber review of thromboembolic and bleeding risk');
    }
    if(mode!=='pradaxa') await page.getByRole('button',{name:'Open dosing assessment'}).click();
    if(region==='INDIA') await page.getByRole('checkbox',{name:/verified the exact Pfizer India Eliquis pack/}).check();
    if(mode==='pradaxa'){
      await page.getByLabel('Verified postoperative Pradaxa hard capsule').selectOption('75 mg');
      await page.getByRole('checkbox',{name:/verified the regional label, surgery date, dosing phase/}).check();
    }
    await page.waitForFunction(expected=>window.result?.doseCandidateReview?.candidate?.dose===expected,dose,{timeout:8000});
    if(mode==='acs-dual') assert.equal(await page.evaluate(()=>window.result.doseCandidateReview.candidate.ruleId),'RIVAROXABAN_EU_ACS_ASA_CLOPIDOGREL');
    assert.deepEqual(errors,[]);
    console.log(`PASS ${region} ${mode} ${dose}`);
    await page.close();
  }
} finally {await browser.close();}
