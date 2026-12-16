'use strict';
// Review-only. Owner must be independently provisioned; never automatically insert credentials.
const v2=require('./schema-contract-v2.cjs');
const contract=structuredClone(v2);
contract.definitions.migration_counters.validator.$jsonSchema.properties._id.enum.push('healthcare_professionals','assessment_amendments');
contract.counterSeedForEmptySyntheticDb.push({_id:'healthcare_professionals',last_id:'0'},{_id:'assessment_amendments',last_id:'0'});
contract.ownerProvisioning='After independent approval, seed counter to the largest existing/provisioned account ID before permitting enrollment; no default owner/password.';
module.exports=contract;
if(require.main===module)console.log(JSON.stringify(contract,null,2));
