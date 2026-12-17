/** Offline synthetic-only validation. Clinical outcomes must be adjudicated independently. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSyntheticCases, inputDigest } from './synthetic-engine-observations.mjs';
import { evaluateDataset, validateResult } from './clinician-comparator.mjs';
import { evaluateNoacDoseCandidate } from '../src/components/noacDoseCandidateEngine.js';
import { getDisplayableDoseCandidate } from '../src/components/doseCandidateDisplayGuard.js';
import { evaluateAnticoagulantSwitch } from '../src/components/anticoagulantSwitchRules.js';
import { resolveSwitchingSourceProfile } from '../src/components/switchingSourceProfileGate.js';
import { integrateSwitchingReview, gateSwitchingDoseCandidate } from '../src/components/integratedSwitchingReview.js';
import { analyzeNoacInteractions } from '../src/components/medicationInteractionChecker.js';

export function expandedCases() {
  const cases=[];
  for (const {region,drug,input:base} of createSyntheticCases().filter(c=>c.scenario==='BASE')) {
    const add=(scenario,indication,input,switchInput=null)=>{
      const payload={doseInput:input,switchInput};
      cases.push({caseId:`SYN27-${region}-${drug.toUpperCase()}-${scenario}`,region,drug,indication,scenario,input:structuredClone(payload),syntheticInputSha256:inputDigest(payload)});
    };
    const phase=(indication,fields)=>({...base,clinicalInfo:{...base.clinicalInfo,indication,...fields}});
    const first={treatmentPhase:'TREATMENT',apixabanTreatmentDay:7,rivaroxabanTreatmentDay:21,initialParenteralDays:5};
    add('DVT_INITIAL','DVT',phase('DVT',first));
    add('DVT_CONTINUATION','DVT',phase('DVT',{...first,apixabanTreatmentDay:8,rivaroxabanTreatmentDay:22,initialParenteralDays:6}));
    add('DVT_EXTENDED','DVT',phase('DVT',{treatmentPhase:'EXTENDED',completedTreatmentMonths:6,priorVteTreatmentCompleted:'Yes',extendedVteRecurrenceRisk:'NOT_HIGH'}));
    const pe=phase('PE',{...first,hestiaInstability:'No',hestiaThrombolysis:'No'});
    add('PE_INITIAL','PE',pe);
    add('PE_BLEEDING','PE',{...pe,clinicalInfo:{...pe.clinicalInfo,activeMajorBleeding:'Yes'},laboratoryVitals:{...pe.laboratoryVitals,activeBleeding:'Yes'}});
    const target=drug[0].toUpperCase()+drug.slice(1);
    const productName={Apixaban:'Eliquis',Rivaroxaban:region==='INDIA'?'Rivaxa':'Xarelto',Dabigatran:'Pradaxa',Edoxaban:region==='EU'?'Lixiana':region==='USA'?'Savaysa':'Supexa OD'}[target];
    const productPresentation={Apixaban:'5 mg film-coated tablet',Rivaroxaban:'20 mg tablet',Dabigatran:'150 mg capsule',Edoxaban:'60 mg film-coated tablet'}[target];
    const switchInput={region,indication:'NVAF',currentAnticoagulant:'Warfarin',newAnticoagulant:target,age:64,inr:1.8,inrDate:'2026-07-07',lastDoseDate:'2026-07-06',lastDoseTime:'20:00',switchDate:'2026-07-08',switchTime:'09:00',today:'2026-07-07',now:'2026-07-07T12:00:00',productName,productPresentation,productIdentityVerified:false,sourceRevisionVerified:false,indicationMappingVerified:false};
    const switchDose={...base,currentAnticoagulant:'Warfarin',clinicalInfo:{...base.clinicalInfo,currentAnticoagulant:'Warfarin',treatmentStatus:'Switching anticoagulant'}};
    add('SWITCH_UNVERIFIED_PLAN','NVAF',switchDose,switchInput);
    add('SWITCH_MALFORMED_AGE','NVAF',switchDose,{...switchInput,age:[64]});
  }
  return cases;
}
export function expandedInputs(){return {datasetType:'FIXED_SYNTHETIC_INPUTS_ONLY',clinicalRelease:'NOT_AUTHORIZED',cases:expandedCases()};}
export function expandedTemplate(){return {schemaVersion:1,datasetType:'SYNTHETIC_ONLY_NO_PATIENT_INFORMATION',cases:expandedCases().map(({caseId,region,drug,indication,syntheticInputSha256})=>({caseId,region,drug,indication,syntheticInputSha256,sourceRevisionId:null,expectedReviewReference:null,observedInputSha256:null,clinicianExpected:null,softwareObserved:null}))};}
export function expandedObservations(){
  const cases=expandedCases().map(c=>{
    const {doseInput,switchInput}=c.input;
    let dose=evaluateNoacDoseCandidate(doseInput), integrated=null, raw=null;
    if(switchInput){
      const sourceProfile=resolveSwitchingSourceProfile(switchInput);
      raw=evaluateAnticoagulantSwitch({...switchInput,sourceProfile});
      const ddi=analyzeNoacInteractions({anticoagulant:c.drug,medications:doseInput.medications,medicationReconciliationStatus:doseInput.medicationReconciliationStatus,crcl:doseInput.laboratoryVitals.crcl,indication:c.indication,regulatoryRegion:c.region});
      integrated=integrateSwitchingReview({switching:raw,dose,ddi,target:switchInput.newAnticoagulant,assessedDrug:c.drug,region:c.region,sourceProfile,currentAnticoagulant:switchInput.currentAnticoagulant,indication:c.indication,submittedPlan:{confirmed:false}});
      if(integrated?.actionable!==false || integrated?.automatedPrescribing!==false || integrated?.requiresClinicianApproval!==true || integrated.assessmentCompleteness==='COMPLETE_SUBMITTED_PLAN_REVIEW') throw Error('Unverified switch escaped hold: '+c.caseId);
      if(c.scenario==='SWITCH_MALFORMED_AGE' && raw.status!=='MANUAL_REVIEW_REQUIRED') throw Error('Malformed age escaped hold: '+c.caseId);
      dose=gateSwitchingDoseCandidate(dose,integrated,'Yes');
    }
    const visible=getDisplayableDoseCandidate(dose);
    if(dose.actionable!==false || dose.automatedPrescribing!==false || dose.requiresClinicianApproval!==true) throw Error('Non-order contract failed: '+c.caseId);
    if((switchInput || c.scenario==='PE_BLEEDING' || (c.region==='INDIA'&&c.drug==='edoxaban')) && (visible!=null || dose.candidate!=null)) throw Error('Candidate escaped hold: '+c.caseId);
    if(!Array.isArray(dose.flags)) throw Error('Missing flag array: '+c.caseId);
    const holdCodes=[...new Set([...dose.flags.filter(f=>!['INFO','INFORMATIONAL'].includes(f?.severity)||(f?.clinicalSeverity!=null&&!['INFO','INFORMATIONAL'].includes(f.clinicalSeverity))).map(f=>f.code),...(raw?.ruleCode?[raw.ruleCode]:[])])];
    return {caseId:c.caseId,region:c.region,drug:c.drug,indication:c.indication,scenario:c.scenario,observedInputSha256:inputDigest(c.input),softwareObserved:validateResult({engineStatus:dose.status,doseText:visible?.dose??null,frequencyText:visible?.frequency??null,ddiStatus:dose.ddiScreeningStatus??null,switchStatus:integrated?.status??null,holdCodes})};
  });
  return {datasetType:'FIXED_SYNTHETIC_SOFTWARE_OBSERVATIONS_NOT_CLINICAL_EXPECTATIONS',scope:'VTE engine and display guard; two unverified transition scenarios per profile with direct switching, source gate, DDI and integrated review. No browser or database E2E.',clinicalRelease:'NOT_AUTHORIZED',independentlyValidatedCases:0,cases};
}
export function compareExpanded(dataset){
  evaluateDataset(dataset);
  const fixed=new Map(expandedTemplate().cases.map(c=>[c.caseId,c]));
  if(dataset.cases.length!==fixed.size) throw Error('All expanded fixed cases are required');
  for(const c of dataset.cases){const base=fixed.get(c.caseId);if(!base||['region','drug','indication','syntheticInputSha256'].some(k=>c[k]!==base[k])) throw Error('Expanded fixture identity or input digest mismatch');if(c.softwareObserved!==null||c.observedInputSha256!==null)throw Error('Prefilled software observation refused');}
  const actual=new Map(expandedObservations().cases.map(c=>[c.caseId,c]));
  return evaluateDataset({...dataset,cases:dataset.cases.map(c=>c.clinicianExpected===null?c:{...c,softwareObserved:actual.get(c.caseId).softwareObserved,observedInputSha256:actual.get(c.caseId).observedInputSha256})});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{const args=process.argv.slice(2);let result;
    if(args.length===2&&args[0]==='--compare'){const bytes=readFileSync(args[1]);if(bytes.length>5*1024*1024)throw Error('Intake too large');result=compareExpanded(JSON.parse(bytes.toString('utf8')));}
    else if(args.length!==1)throw Error('Choose --inputs, --template, --observe, --check or --compare <file>');
    else if(args[0]==='--inputs')result=expandedInputs();else if(args[0]==='--template')result=expandedTemplate();else if(args[0]==='--observe')result=expandedObservations();else if(args[0]==='--check'){if(expandedObservations().cases.length!==84)throw Error('Unexpected case count');console.log('NOACare EXPANDED SYNTHETIC VALIDATION PASSED: 84 fixtures; no clinical approval.');}else throw Error('Unknown mode');
    if(result)console.log(JSON.stringify(result,null,2));
  }catch(e){console.error('Expanded synthetic validation FAILED:',e.message);process.exitCode=1;}
}
