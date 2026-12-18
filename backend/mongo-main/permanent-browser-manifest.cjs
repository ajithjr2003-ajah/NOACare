'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),final=require('./permanent-final-manifest.cjs'),gate=require('./permanent-clinical-admission.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const parentRuntimeSha256='aa28acb3f8f3c23f9cc64ab08249c61badf53975d78e83aa4a394c7ce5a1d786';
const names=['browser-clinician-authorization.jsx','browser-dashboard.jsx','browser-ledger-contract.mjs','browser-ledger-contract.test.mjs','permanent-browser-manifest.cjs','permanent-browser-render-server.cjs','permanent-browser-render.Dockerfile'].map(n=>'backend/mongo-main/'+n).sort();
function verify(root,assets=gate.loadAssets(path.join(root,'frontend/dist'))){
 const checked=final.verify(root);if(checked.final.digest!==parentRuntimeSha256)throw Error('BROWSER_PARENT_CHANGED');
 const file=path.join(root,'backend/mongo-main/browser-runtime-manifest.json');const bytes=fs.readFileSync(file),m=JSON.parse(bytes);
 if(m.format!=='NOACARE_BROWSER_RUNTIME_V1'||m.parentRuntimeSha256!==parentRuntimeSha256||m.previousFrontendSha256!==final.frontendSha256||m.frontendSha256!==assets.sha256||m.frontendSha256===final.frontendSha256||!Array.isArray(m.additions)||JSON.stringify(m.additions.map(f=>f.path).sort())!==JSON.stringify(names))throw Error('BROWSER_RUNTIME_BINDING');
 for(const f of m.additions)final.exact(root,f);
 return {manifest:m,digest:sha(bytes),sourceFiles:checked.sourceFiles+m.additions.length};
}
if(require.main===module){try{const r=verify(path.resolve(__dirname,'../..'));console.log(JSON.stringify({status:'BROWSER_IMAGE_CONTENT_VERIFIED',sourceFiles:r.sourceFiles,browserRuntimeSha256:r.digest,frontendSha256:r.manifest.frontendSha256}));}catch(e){console.error(e.message);process.exitCode=1;}}
module.exports={verify,names,parentRuntimeSha256,sha};
