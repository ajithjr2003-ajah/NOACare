const {isDeepStrictEqual}=require('node:util');
async function verifySynthetic89(body){
 if(!body?.input||typeof body.input!=='object'||Array.isArray(body.input)||Object.keys(body).sort().join()!=='input,observed'||['reference','candidate','actionable','dose','frequency','clinicalRelease','screeningCompleted','interactionReview','switchingReview'].some(k=>Object.hasOwn(body.input,k)))return false;
 const {assessBayer89}=await import('../../frontend/src/components/india89.mjs');
 const result=assessBayer89(body.input);
 return result.status!=='HELD'&&isDeepStrictEqual(result,body.observed);
}
module.exports={verifySynthetic89};
