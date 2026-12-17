'use strict';
// Preflight for literal relative frontend imports; not a replacement for Vite.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../frontend');
function exactFile(p){const rel=path.relative(root,path.resolve(p));if(rel.startsWith('..')||path.isAbsolute(rel))return false;let here=root;for(const part of rel.split(path.sep)){if(!fs.existsSync(here)||!fs.statSync(here).isDirectory()||!fs.readdirSync(here).includes(part))return false;here=path.join(here,part);}return fs.statSync(here).isFile();}
const exts=['.js','.jsx','.mjs','.cjs','.ts','.tsx','.json','.css'];
const visited=new Set(),missing=[];
function visit(p){if(visited.has(p))return;visited.add(p);if(!/\.(?:js|jsx|mjs|cjs|ts|tsx|css)$/.test(p))return;
 const source=fs.readFileSync(p,'utf8');
 const re=/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\(\s*|@import\s*)['"](\.[^'"\n]+)['"]/g;
 for(const m of source.matchAll(re)){const q=path.resolve(path.dirname(p),m[1]);const target=[q,...exts.map(e=>q+e),...exts.map(e=>path.join(q,'index'+e))].find(exactFile);if(!target){missing.push(`${path.relative(root,p)}: ${m[1]}`);continue;}visit(target);}
}
const entry=path.join(root,'src/main.jsx');if(!exactFile(entry))throw Error('Missing frontend entry');visit(entry);
for(const rel of ['public/assets/noacare-logo.png','public/favicon.svg','public/noacare-evidence-library.html'])if(!exactFile(path.join(root,rel)))missing.push(rel);
if(missing.length){console.error('MISSING OR INCORRECTLY CASED FRONTEND PATHS:\n'+missing.join('\n'));process.exitCode=1;}else console.log(`FRONTEND SOURCE IMPORT PREFLIGHT: PASS (${visited.size} reachable files; literal relative imports only)`);
