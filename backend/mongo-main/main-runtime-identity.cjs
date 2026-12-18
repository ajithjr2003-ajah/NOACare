'use strict';
// Read-only privilege verification. Does not authorize schema apply or clinical release.
const HOST='noacare.coan6ou.mongodb.net', DB='NOACare', USER='NOACareRuntimeApp';
function uriCheck(uri){
 if(typeof uri!=='string'||!uri.startsWith('mongodb+srv://')||/[\r\n\t]/.test(uri))throw Error('INVALID_URI');
 let u;try{u=new URL(uri)}catch{throw Error('INVALID_URI')}
 if(u.hostname!==HOST||u.port||u.pathname!==`/${DB}`||u.username!==USER||!u.password||u.hash)throw Error('INCORRECT_RUNTIME_TARGET');
 const allowed=new Map([['retrywrites','true'],['w','majority'],['authsource','admin'],['tls','true']]);const seen=new Set();
 for(const [k,v] of u.searchParams){const key=k.toLowerCase();if(seen.has(key)||!allowed.has(key)||allowed.get(key)!==v)throw Error('UNSAFE_URI_OPTIONS');seen.add(key)}
 for(const k of ['retrywrites','w','authsource'])if(!seen.has(k))throw Error('MISSING_URI_OPTIONS');return uri;
}
function evaluate(response,expected){
 const a=response?.authInfo,users=a?.authenticatedUsers,privs=a?.authenticatedUserPrivileges;
 const required=new Set(expected.flatMap(p=>p.actions.map(x=>`${p.resource.collection}:${x}`)));
 if(response?.ok!==1||!Array.isArray(users)||users.length!==1||users[0]?.user!==USER||users[0]?.db!=='admin'||!Array.isArray(privs)||!privs.length)return {verified:false,proposalMatches:false,missingCount:required.size,unexpectedCount:null};
 const actual=new Set();let extra=0;
 for(const p of privs){const r=p?.resource;if(!r||!Array.isArray(p.actions)||!p.actions.length||p.actions.some(x=>typeof x!=='string'||!x))return {verified:false,proposalMatches:false,missingCount:required.size,unexpectedCount:null};
 if(Object.keys(r).sort().join(',')!=='collection,db'||r.db!==DB||typeof r.collection!=='string'){extra+=p.actions.length;continue;}
 for(const x of p.actions)actual.add(`${r.collection}:${x}`);
 }
 const missing=[...required].filter(x=>!actual.has(x)),unexpected=[...actual].filter(x=>!required.has(x));
 return {verified:true,proposalMatches:missing.length===0&&unexpected.length===0&&extra===0,missingCount:missing.length,unexpectedCount:unexpected.length+extra};
}
module.exports={uriCheck,evaluate};
