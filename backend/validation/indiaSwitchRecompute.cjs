'use strict';
// Backend uses the identical pure transition replay as saved-review UI.
const {indiaWallClock}=require('./indiaWallClock117.cjs');
async function recomputeIndiaSwitchingReview(data,dose,ddi,serverNow=new Date()){
 const shared=await import('../../frontend/src/components/indiaSwitchRecompute117.mjs');
 return shared.recomputeIndiaSwitchingReview(data,dose,ddi,serverNow);
}
module.exports={recomputeIndiaSwitchingReview,indiaWallClock};
