"use strict";
// Runs real test suites and enforces exact TAP footer totals. No database or network
// is invoked by this wrapper; test files are the existing offline regression suites.
const {spawnSync}=require('node:child_process');
const {readdirSync}=require('node:fs');
const {resolve}=require('node:path');
function verifyTap(stdout, expected, status) {
  if(!Number.isSafeInteger(expected)||expected<1||status!==0||typeof stdout!=='string')throw Error('Test process failed or invalid expected count');
  const lines=stdout.trimEnd().split(/\r?\n/);
  // Node TAP reporter terminates with these seven count fields and duration.
  const footer=lines.slice(-8);
  const keys=['tests','suites','pass','fail','cancelled','skipped','todo'];
  const counts={};
  for(let i=0;i<keys.length;i++){
    const match=footer[i]?.match(new RegExp(`^# ${keys[i]} (0|[1-9]\\d*)$`));
    if(!match)throw Error('Missing or malformed TAP summary: '+keys[i]);
    counts[keys[i]]=Number(match[1]);
  }
  if(!/^# duration_ms \d+(?:\.\d+)?$/.test(footer[7]||''))throw Error('Missing TAP duration');
  if(counts.tests!==expected||counts.pass!==expected||['fail','cancelled','skipped','todo'].some(k=>counts[k]!==0))throw Error('Unexpected TAP totals: '+JSON.stringify(counts));
  return counts;
}
function run(args){
  if(args.length!==2||!['frontend','backend'].includes(args[0])||!(/^[1-9]\d{0,5}$/).test(args[1]))throw Error('Use frontend|backend and an exact expected test count');
  const [suite,count]=args;
  const cwd=resolve(__dirname,'../..',suite);
  const files=suite==='backend'?readdirSync(resolve(cwd,'tests')).filter(f=>f.endsWith('.test.cjs')).sort().map(f=>'tests/'+f):[];
  if(suite==='backend'&&!files.length)throw Error('No backend regression files');
  const result=spawnSync(process.execPath,['--test','--test-reporter=tap',...files],{cwd,encoding:'utf8',maxBuffer:32*1024*1024,timeout:600000,windowsHide:true});
  process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');
  if(result.error)throw result.error;
  const totals=verifyTap(result.stdout,Number(count),result.status);
  console.log('NOACARE EXACT REGRESSION TOTALS PASSED '+suite+' '+JSON.stringify(totals));
}
if(require.main===module){try{run(process.argv.slice(2));}catch(e){console.error('RELEASE TEST GATE FAILED:',e.message);process.exitCode=1;}}
module.exports={verifyTap};
