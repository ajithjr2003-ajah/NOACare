import {evaluateNoacDoseCandidate} from '../../../frontend/src/components/noacDoseCandidateEngine.js';
import {getDisplayableDoseCandidate} from '../../../frontend/src/components/doseCandidateDisplayGuard.js';
import {normalizeCreatinine} from '../../../frontend/src/components/renalMeasurement.mjs';
import {calculateCockcroftGault} from '../../../frontend/src/components/cockcroftGault.mjs';
import {writeFileSync} from 'node:fs';
const records=[], inputs=[];
const oral=name=>({name,route:'Oral',routeConfirmed:true});
for (const region of ['USA','EU']) for(const indication of region==='EU'?['NVAF','DVT','PE']:['NVAF']){
 for (const ingredient of ['quinidine','verapamil','amiodarone']){
  // Fixed expectations specified before execution. Age 68, male. 75 kg and
  // 132.6 µmol/L yields exactly 50 mL/min. 60 kg and 88.4 yields 60.
  const cases=[
    ['above',75,'132.59','60 mg'],['exact',75,'132.6','30 mg'],['below',75,'132.61','30 mg'],
    ['low weight',60,'88.4',region==='USA'?'60 mg':'30 mg'],
    ['two criteria',60,'132.6','30 mg'],['missing',75,'',null],
    ['bleeding',75,'88.4',null],['unconfirmed route',75,'88.4',null],
    ['additional NSAID',75,'88.4',null],['stale CrCl',75,'132.6',null],
    ['unconfirmed product',75,'88.4',null],['renal floor',75,'442','30 mg'],
    ['below floor',75,'442.1',null]
  ];
  if(region==='USA') cases.push(['upper',95,'88.4','60 mg'],['above upper',96,'88.4',null]);
  if(indication!=='NVAF') cases.push(['short lead-in',75,'88.4',null]);
  for(const [kind,weight,raw,dose] of cases){
    const serumCreatinine=normalizeCreatinine(raw,'µmol/L');
    const crcl=calculateCockcroftGault({ageYears:68,weightKg:weight,sex:'male',creatinineMgDl:serumCreatinine});
    const input={drug:'edoxaban',region,patient:{age:68,sex:'male',weight},
      clinicalInfo:{indication,activeMajorBleeding:'No',mechanicalValve:'No',rheumaticMitralStenosis:'No',pregnancy:'No',
       ...(indication==='NVAF'?{}:{treatmentPhase:'TREATMENT',initialParenteralDays:kind==='short lead-in'?4:5,
       hestiaInstability:'No',hestiaThrombolysis:'No'})},
      laboratoryVitals:{crcl:kind==='stale CrCl'?51:crcl,serumCreatinine,serumCreatinineRaw:raw,serumCreatinineUnit:'µmol/L',
        activeBleeding:kind==='bleeding'?'Yes':'No',liverDisease:'No',cirrhosis:'No'},
      medications:[{...oral(ingredient),routeConfirmed:kind!=='unconfirmed route'},...(kind==='additional NSAID'?[oral('ibuprofen')]:[])],
      medicationReconciliationStatus:'COMPLETE',additionalSafety:{severeHypersensitivity:'No',hepaticCoagulopathy:'No',triplePositiveAPS:'No',breastfeeding:'No',edoxabanPgpProductConfirmed:kind!=='unconfirmed product'}};
    inputs.push(input);
    const r=evaluateNoacDoseCandidate(input), c=getDisplayableDoseCandidate(r);
    const observed=c?c.dose+' '+c.frequency:'Hold',expected=dose?dose+' Once daily':'Hold';
    const pass=observed===expected && (dose?c?.ruleId==='EDOXABAN_'+region+'_PGP_NO_EXTRA_REDUCTION' && r.ruleReview.ddiAlerts[0]?.labelDisposition==='EDOXABAN_NO_EXTRA_REDUCTION':r.candidate==null);
    records.push({id:'RC-'+(records.length+1),region,product:region==='USA'?'Savaysa':'Lixiana',indication,ingredient,kind,input,expected,observed,
      flags:r.flags.map(f=>f.code),interaction:r.ruleReview.ddiAlerts?.map(a=>a.labelDisposition||a.code),pass});
  }
 }
}
writeFileSync('observations.json',JSON.stringify(records,null,2));
console.log('cases',records.length,'failed',records.filter(r=>!r.pass).length);
if(records.some(r=>!r.pass)){console.log(records.find(r=>!r.pass));process.exitCode=1;}
const timings=[];
for(let i=0;i<5000;i++){
 const begin=performance.now();evaluateNoacDoseCandidate(inputs[i%inputs.length]);timings.push(performance.now()-begin);
}
timings.sort((a,b)=>a-b);
console.log({node:process.version,platform:process.platform,count:timings.length,p50ms:timings[2499],p95ms:timings[4749],maxms:timings.at(-1),processMemory:process.memoryUsage()});
