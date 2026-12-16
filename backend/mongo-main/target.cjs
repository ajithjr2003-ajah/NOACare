'use strict';
// Main target is separate from the synthetic runtime. This module authorizes no mutations.
const HOST='noacare.coan6ou.mongodb.net', TARGET='NOACare', USER='NOACare';
function mainUri(uri){
 if(typeof uri!=='string'||!uri.startsWith('mongodb+srv://')||/[\r\n\t]/.test(uri))throw Error('MAIN_SRV_REQUIRED');
 let u;try{u=new URL(uri)}catch{throw Error('INVALID_MAIN_URI')}
 if(u.hostname!==HOST||u.port||u.pathname!==`/${TARGET}`||u.username!==USER||!u.password||u.hash)throw Error('EXACT_MAIN_TARGET_REQUIRED');
 const seen=new Set(), allowed=new Set(['retrywrites','w','authsource','tls','appname']);
 for(const [name,value] of u.searchParams){const k=name.toLowerCase();if(!allowed.has(k)||seen.has(k)||(['tls','retrywrites'].includes(k)&&value!=='true')||(k==='w'&&value!=='majority')||(k==='authsource'&&value!=='admin'))throw Error('UNSAFE_MAIN_URI_OPTION');seen.add(k)}
 if(!['retrywrites','w','authsource'].every(k=>seen.has(k)))throw Error('REQUIRED_MAIN_URI_OPTIONS');
 return uri;
}
function assertTarget(db){if(db?.databaseName!==TARGET)throw Error('EXACT_MAIN_TARGET_REQUIRED');}
module.exports={HOST,TARGET,USER,mainUri,assertTarget};
