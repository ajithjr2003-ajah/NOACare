'use strict';
const scopeGate=require('./permanent-final-signed-scope.cjs');
const {createClient}=require('./permanent-checkpoint-client.cjs');
const {createCoordinator}=require('./permanent-ledger-coordinator.cjs');
const {repository}=require('./permanent-final-ledger-mongo.cjs');
async function configure({env,ctx,service,baseBindings,clinicalTrust,deploymentTrust,accountTrustPin}){
 if(env.NOACARE_SIGNED_LEDGER_MODE===undefined||env.NOACARE_SIGNED_LEDGER_MODE==='disabled')return null;
 if(env.NOACARE_SIGNED_LEDGER_MODE!=='enabled')throw Error('SIGNED_MODE_INVALID');
 const bindings={...baseBindings,authorizationPin:env.NOACARE_AUTHORIZATION_KEY_PIN,exportPin:env.NOACARE_EXPORT_KEY_PIN,checkpointClientPin:env.NOACARE_CHECKPOINT_CLIENT_KEY_PIN,checkpointServicePin:env.NOACARE_CHECKPOINT_SIGNING_KEY_PIN,checkpointOrigin:env.NOACARE_CHECKPOINT_ORIGIN};
 const grant=JSON.parse(scopeGate.privateFile(env.NOACARE_SIGNED_LEDGER_SCOPE_FILE).toString('utf8'));
 const scope=scopeGate.admit({ctx,service,grant,bindings,clinicalTrust,deploymentTrust,accountTrustPin});
 const checkpoint=createClient({origin:bindings.checkpointOrigin,clientPrivatePem:scopeGate.privateFile(env.NOACARE_CHECKPOINT_CLIENT_PRIVATE_KEY),clientKeyPin:bindings.checkpointClientPin,servicePublicPem:scopeGate.privateFile(env.NOACARE_CHECKPOINT_SERVICE_PUBLIC_KEY),serviceKeyPin:bindings.checkpointServicePin,deploymentSha256:bindings.runtimeSha256});
 const authPem=scopeGate.privateFile(env.NOACARE_AUTHORIZATION_PRIVATE_KEY).toString('utf8'),exportPem=scopeGate.privateFile(env.NOACARE_EXPORT_PRIVATE_KEY).toString('utf8');
 // Distinct key checks are also performed by the coordinator. Old ledger key rotation is intentionally not inferred.
 const coord=createCoordinator({repository:repository({ctx,scope}),checkpoint,authorizationPem:authPem,exportPem,authorizationPin:bindings.authorizationPin,exportPin:bindings.exportPin,checkpointClientPin:bindings.checkpointClientPin,checkpointServicePin:bindings.checkpointServicePin});
 const assertActive=()=>scopeGate.assertScope(scope,ctx);assertActive();
 // Valid protocol sentinel outside clinical decimal-ID range; no clinical record written.
 if(await checkpoint.read('assessment:9999999999999999999')!==null)throw Error('CHECKPOINT_SENTINEL_NOT_EMPTY');assertActive();
 return Object.freeze({expiresAt:scope.expiresAt,assertActive,run:(...args)=>{assertActive();return coord.run(...args);}});
}
module.exports={configure};
