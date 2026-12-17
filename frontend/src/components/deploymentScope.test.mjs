import test from 'node:test';
import assert from 'node:assert/strict';
import {parseDeploymentScope,deploymentRegionAllowed} from './deploymentScope.mjs';
test('explicit deployment configuration rejects unknown values',()=>{assert.equal(parseDeploymentScope(undefined),'international');assert.equal(parseDeploymentScope('india-only'),'india-only');assert.equal(parseDeploymentScope('international'),'international');assert.throws(()=>parseDeploymentScope('India'));});
test('India-only build policy refuses foreign and unidentified regions',()=>{for(const value of ['USA','EU',null,undefined,'',' India '])assert.equal(deploymentRegionAllowed(value,true),false);assert.equal(deploymentRegionAllowed('India',true),true);});
test('international development preserves existing region eligibility',()=>{for(const value of ['India','USA','EU',''])assert.equal(deploymentRegionAllowed(value,false),true);});
