'use strict';
// Review only: no DDL or seeding. A version-bound amendment cannot silently change its source.
const contract=structuredClone(require('./schema-contract-v3.cjs'));
const amendment=contract.definitions.assessment_amendments.validator.$jsonSchema;
amendment.required.push('source_assessment_version');
amendment.properties.source_assessment_version={bsonType:'int',minimum:1,maximum:2147483647};
module.exports=contract;
if(require.main===module)console.log(JSON.stringify(contract,null,2));
