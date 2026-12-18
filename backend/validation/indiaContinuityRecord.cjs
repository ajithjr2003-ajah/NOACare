'use strict';
const {continuityRecordIssue,reviewContinuityRecord}=require('../../frontend/src/components/indiaContinuityRecord.mjs');
function context(data){return {region:data?.regulatoryRegion,clinicalInfo:data?.clinicalInfo,laboratoryVitals:data?.laboratoryVitals,medicationDetails:data?.medicationDetails};}
function continuityIssue(data){const m=data?.medicationDetails;return continuityRecordIssue(context(data),m?.indiaContinuityRecord);}
function continuityReview(data){return reviewContinuityRecord(context(data),data?.medicationDetails?.indiaContinuityRecord);}
module.exports={continuityIssue,continuityReview};
