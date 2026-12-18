import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import binary from '@sparticuz/chromium';
const browser = await chromium.launch({ executablePath: await binary.executablePath(), args: binary.args });
try {
for(const width of [390,768,1024,1440]){
 const page=await browser.newPage({viewport:{width,height:900}});
 page.setDefaultTimeout(4000);
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 const data={patientId:'SYNTH',age:'68',height:'171',weight:'75',sex:'male',creatinine:'1',crcl:75,regulatoryRegion:'EU',
 laboratoryVitals:{serumCreatinine:'1',crcl:75,renalSpecialistReviewStatus:'DOCUMENTED'}};
 await page.addInitScript(()=>{
 sessionStorage.setItem('noacare_access_confirmed','true');
 sessionStorage.setItem('noacare_assessment_draft_123',JSON.stringify({databasePatientId:7,databaseAssessmentId:9,assessmentStep:5,assessmentVersion:2,assessmentData:{patient:{age:66}}}));
 });
 let writes=0; let saved;
 await page.route('**/api/**',async route=>{
 const req=route.request(), path=new URL(req.url()).pathname;
 let json={patients:[],summary:{}};
 if(path.endsWith('/session'))json={user:{id:'123',first_name:'Fixture',professional_role:'doctor'}};
 if(path.endsWith('/csrf'))json={csrfToken:'synthetic'};
 if(path.endsWith('/assessment/9'))json={assessment:{id:9,patient_id:7,status:'draft',version:3,current_step:1,patient_data:data}};
 if(req.method()==='PATCH'){writes++;await new Promise(resolve=>setTimeout(resolve,500));saved=req.postDataJSON();json={patient:{id:7},assessment:{id:9,version:4}};}
 return route.fulfill({json});
 });
 page.on('dialog',d=>d.accept());
 const t=Date.now();
 await page.goto(process.env.NOACARE_BROWSER_FIXTURE_URL || 'http://127.0.0.1:5189/');
 try{
 await page.locator('.primary-action').first().click();
 await page.locator(".patient-workspace").waitFor();
 for(const label of ['Patient ID','Age','Height','Weight','Liver Status']){
   assert.equal(await page.getByLabel(label,{exact:false}).count(),1,label);
 }
 assert.equal(await page.getByRole('radiogroup',{name:/Sex/}).count(),1);
 const input=page.locator('[name=creatinine]');
 assert.equal(await input.inputValue(),'1');
 const ready=Date.now()-t;
 await page.locator('[name=creatinineUnit]').selectOption('µmol/L');
 assert.equal(await input.inputValue(),'');
 await input.fill('132.6');
 await page.locator(".renal-result").getByText(/50[.]0 mL/).waitFor();
 const draft=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('noacare_assessment_draft_123')));
 assert.equal(draft.assessmentData.laboratoryVitals.serumCreatinine,'1.5');
 assert.equal(draft.assessmentData.laboratoryVitals.crcl,50);
 assert.equal(draft.assessmentData.laboratoryVitals.renalSpecialistReviewStatus,'NOT_DOCUMENTED');
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 assert.equal(overflow,0);
 await page.locator('.patient-next-button').evaluate(el=>{ el.click(); el.click(); });
 await page.locator('.nc-assessment-frame[inert]').waitFor();
 await page.locator('.ci-next-button').waitFor();
 assert.equal(saved.patientData.creatinine,'1.5');
 assert.equal(saved.expectedVersion,3);assert.equal(writes,1);
 assert.deepEqual(errors,[]);
 console.log({width,ready,overflow,normalized:saved.patientData.creatinine,crcl:saved.patientData.crcl,fixture:true});
 }catch(e){console.log(errors,(await page.locator('body').innerText()).slice(0,400));throw e}
 await page.close();
}
}finally{await browser.close()}
