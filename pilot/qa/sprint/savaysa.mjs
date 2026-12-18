import {chromium} from 'playwright-core';
import binary from '@sparticuz/chromium';
import assert from 'node:assert/strict';
const b=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args});
try{
for(const width of [390,1280]){
 const p=await b.newPage({viewport:{width,height:900}});
 p.setDefaultTimeout(6000);
 await p.goto('http://127.0.0.1:5192/.pilot-fixture.html?edoxaban&usa');
 const verify=p.getByLabel(/The prescriber verified short-term/);
 assert.ok(await verify.isDisabled());
 await p.getByLabel(/I verified the exact regional edoxaban product/).check();
 await verify.check();
 await p.waitForFunction(()=>window.result?.doseCandidateReview?.candidate?.dose==='30 mg');
 await verify.uncheck();
 await p.waitForFunction(()=>!window.result?.doseCandidateReview?.candidate);
 console.log('PASS Savaysa product and short-term confirmation, candidate, reset',width);
 await p.close();
}
}finally{await b.close()}
