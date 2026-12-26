/**
 * NOACare Update 24 — deterministic, non-clinical source-traceability inventory.
 * It verifies local file identity and mapping completeness. It does not read or
 * interpret PDF recommendations, certify label currency or authorize prescribing.
 * No database or network operations.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, basename } from 'node:path';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(scriptDir, '..');
const projectDir = resolve(frontendDir, '..');
const sourceDir = join(frontendDir, 'NOACare_Evidence_References');
const reportDir = join(frontendDir, 'verification', 'master24-evidence');
const registryPath = join(sourceDir, 'clinical_evidence_registry.json');
const coveragePath = join(projectDir, 'pilot', 'evidence', 'NOACare_12_Drug_Region_Clinical_Coverage.csv');
const tracePath = join(projectDir, 'pilot', 'evidence', 'NOACare_Clinical_Evidence_Traceability.csv');
export const DRUGS = Object.freeze(['apixaban','rivaroxaban','dabigatran','edoxaban']);
export const REGIONS = Object.freeze(['USA','EU','INDIA']);

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export function parseCsv(text) {
  if (typeof text !== 'string') throw new TypeError('CSV must be text');
  const rows = []; let row = []; let field = ''; let quoted = false; let closed = false;
  for (let i=0; i<text.length; i++) {
    const c=text[i];
    if (quoted) {
      if (c==='"' && text[i+1]==='"') {field+='"';i++;}
      else if (c==='"') {quoted=false;closed=true;}
      else field+=c;
    } else if (c==='"') {
      if (field!=='' || closed) throw new Error('Malformed CSV quoting');
      quoted=true;
    } else if (c===',') {row.push(field);field='';closed=false;}
    else if (c==='\n' || c==='\r') {
      if (c==='\r' && text[i+1]==='\n') i++;
      row.push(field); if (!(row.length===1 && row[0]==='')) rows.push(row);
      row=[];field='';closed=false;
    } else {
      if (closed) throw new Error('Unexpected characters after CSV closing quote');
      field+=c;
    }
  }
  if (quoted) throw new Error('Unterminated CSV quote');
  if (field!=='' || row.length || closed) {row.push(field); rows.push(row);}
  if (!rows.length || rows[0].length<2) throw new Error('Missing CSV header');
  rows[0][0]=rows[0][0].replace(/^\uFEFF/,'');
  const headings=rows.shift();
  if (new Set(headings).size!==headings.length) throw new Error('Duplicate CSV header');
  return rows.map((cells,index)=> {
    if(cells.length!==headings.length) throw new Error(`CSV column mismatch at record ${index+1}`);
    return Object.fromEntries(headings.map((key,i)=>[key,cells[i]]));
  });
}

function dataFiles(referenceDir) {
  return readdirSync(referenceDir).filter(name=> name.endsWith('.pdf')).sort().map(name=>({
    filename:name, sha256:sha256(readFileSync(join(referenceDir,name)))
  }));
}

export function validateRegistryRecord(record, actualDocuments) {
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
      typeof record.id !== 'string' || !record.id.trim() ||
      !DRUGS.includes(record.drug) || !REGIONS.includes(record.jurisdiction) ||
      typeof record.verification_status !== 'string' || !record.verification_status.trim()) {
    throw new Error('Invalid evidence registry entry');
  }
  if (record.document!==null && record.document!==undefined) {
    if (typeof record.document!=='string' || basename(record.document)!==record.document ||
        !/^[A-Za-z0-9_.-]+\.pdf$/.test(record.document) || !actualDocuments.has(record.document)) {
      throw new Error(`Missing, unsafe or unlisted evidence document: ${record.id}`);
    }
  }
  const rejectedStatus = /MISMATCH|NOT_PRESENT|EVIDENCE_GAP|NOT_INDIAN|US_FDA_LABEL_NOT/i.test(record.verification_status);
  // A misnamed US label or expressly noted India product gap must NEVER be
  // counted as a verified corresponding Indian product source.
  return {
    id:record.id, document:record.document ?? null, verificationStatus:record.verification_status,
    sourceFilePresent:typeof record.document==='string',
    eligibleForRegionSourceInventory:typeof record.document==='string' && !rejectedStatus,
    independentClinicalValidation:'NOT_ATTESTED'
  };
}

export function buildAudit({ registry, coverage, traceability, pdfInventory, datasetHashes }) {
  if (!registry || !Array.isArray(registry.records) || !Array.isArray(coverage) ||
      !Array.isArray(traceability) || !Array.isArray(pdfInventory)) throw new Error('Malformed audit inputs');
  const actualDocuments = new Set(pdfInventory.map(item=>item.filename));
  if (actualDocuments.size!==pdfInventory.length) throw new Error('Duplicate reference PDF');
  const records = registry.records.map(r=>({drug:r.drug, region:r.jurisdiction,
    ...validateRegistryRecord(r,actualDocuments)}));
  if (new Set(records.map(r=>r.id)).size!==records.length) throw new Error('Duplicate source registry ID');
  if (coverage.length!==DRUGS.length*REGIONS.length) throw new Error('Clinical coverage matrix must contain 12 unique drug-region rows');
  const seen = new Set();
  const matrix = coverage.map(r=>{
    const drug = typeof r.Drug==='string' ? r.Drug.toLowerCase() : '';
    const region = r.Region;
    if(!DRUGS.includes(drug) || !REGIONS.includes(region)) throw new Error('Unsupported clinical coverage matrix drug-region');
    const key=`${region}/${drug}`;
    if(seen.has(key)) throw new Error(`Duplicate clinical coverage profile: ${key}`);
    seen.add(key);
    const sourceRecords=records.filter(s=>s.drug===drug&&s.region===region);
    const traceRows=traceability.filter(t=>t.Region===region && t.Drug.toLowerCase()===drug);
    const validation=r['Independent clinical validation'];
    if(typeof validation!=='string' || !validation.trim()) throw new Error(`Missing independent clinical validation field: ${key}`);
    return {
      region, drug, namedEvidence:r['Named evidence'],
      executableScopeClaim:r['Executable dose scope (clinician review)'],
      ddiHandlingClaim:r['DDI handling'], switchingHandlingClaim:r['Switching handling'],
      unresolvedOrHeld:r['Unresolved or held'], evidenceDisposition:r['Evidence disposition'],
      reportedIndependentClinicalValidation:validation,
      independentClinicalValidationAttested:false,
      sourceRegistry:sourceRecords,
      directlyScopedRuleIdentifiers:traceRows.map(t=>t['Rule identifier']).sort(),
      needsExpertReview:true
    };
  }).sort((a,b)=> REGIONS.indexOf(a.region)-REGIONS.indexOf(b.region) || DRUGS.indexOf(a.drug)-DRUGS.indexOf(b.drug));
  if(seen.size!==12) throw new Error('Missing clinical coverage profile');
  const ruleNames=traceability.map(t=>t['Rule identifier']);
  if(ruleNames.some(x=>typeof x!=='string'||!x.trim()) || new Set(ruleNames).size!==ruleNames.length) throw new Error('Duplicate or blank traceability rule identifier');
  return {
    reportType:'OFFLINE_EVIDENCE_PROVENANCE_INVENTORY_NOT_CLINICAL_VALIDATION',
    scope:'4 anticoagulants x 3 prescribing regions',
    sourceDatasetSha256:datasetHashes,
    summary:{
      drugRegionProfiles:matrix.length,
      independentlyValidatedProfiles:0,
      profilesPendingExpertReview:matrix.length,
      registryEntries:records.length,
      registryEntriesNotMatchingJurisdiction:records.filter(r=>!r.eligibleForRegionSourceInventory).length,
      directlyScopedTraceabilityRows:traceability.filter(t=>REGIONS.includes(t.Region)&&DRUGS.includes(t.Drug.toLowerCase())).length,
      referencePdfFiles:pdfInventory.length,
      clinicalRelease:'NOT_AUTHORIZED',
      databaseE2E:'NOT_EXECUTED_BY_THIS_AUDIT'
    },
    fileInventory:pdfInventory, matrix,
    limitations:[
      'SHA256 confirms the archived file bytes, not the accuracy, jurisdiction, currency or authenticity of drug information.',
      'Recorded source status and coverage statements are unverified project claims; no medical recommendation was adjudicated.',
      'No PDF sections were interpreted, no clinical dose rules changed and no prescribing was authorized.',
      'A product label or official guideline must be reviewed independently at the exact revision and rule level.',
      'The ledger contains only the supplied register and traceability rows; absence does not prove an evidence source does not exist.'
    ]
  };
}

export function csvEscape(value) {
  const text=String(value??'');
  return /[",\r\n]/.test(text)?`"${text.replaceAll('"','""')}"`:text;
}
export function renderAuditCsv(report) {
  const heads=['Region','Drug','Named evidence','Registry matching entries','Traceability rows',
    'Reported validation','Independent validation attested','Expert review needed','Evidence disposition'];
  return [heads,...report.matrix.map(r=>[
    r.region,r.drug,r.namedEvidence,r.sourceRegistry.filter(x=>x.eligibleForRegionSourceInventory).length,
    r.directlyScopedRuleIdentifiers.length,r.reportedIndependentClinicalValidation,
    'NO','YES',r.evidenceDisposition
  ])].map(row=>row.map(csvEscape).join(',')).join('\n')+'\n';
}
export function renderAuditMarkdown(report) {
  const s=report.summary;
  return `# NOACare master evidence traceability — mechanical inventory\n\n`+
  `**Status: NOT CLINICALLY VALIDATED. No patient-care release.**\n\n`+
  `Source snapshots: ${s.referencePdfFiles} PDF files; ${s.registryEntries} named registry records; ${s.directlyScopedTraceabilityRows} scoped traceability identifiers.\n\n`+
  `All **${s.drugRegionProfiles}** drug-region profiles require independent clinician and current product-label review. This report does not certify dosing, DDI or switching correctness.\n\n`+
  `| Region | Drug | Eligible registered source files | Direct traceability IDs | Independent clinical validation |\n|---|---|---:|---:|---|\n`+
  report.matrix.map(r=>`| ${r.region} | ${r.drug} | ${r.sourceRegistry.filter(x=>x.eligibleForRegionSourceInventory).length} | ${r.directlyScopedRuleIdentifiers.length} | NOT ATTESTED |`).join('\n')+'\n\n'+
  `## Independent expert checklist\n\n- [ ] Confirm current regulatory authorization and exact product, strength and label revision for each region.\n- [ ] Reconcile every executable dose rule against the applicable official source and scope.\n- [ ] Reconcile DDI and transition criteria against exact medicine, route, indication and treatment phase.\n- [ ] Adjudicate expected versus actual results using independently reviewed synthetic cases.\n- [ ] Record reviewer identity, date, discrepancies and risk disposition outside this software-generated inventory.\n\n`+
  `## Limitations\n\n${report.limitations.map(x=>'- '+x).join('\n')}\n`;
}

// Two historical CSVs were committed by Git with LF, while their pinned
// user-supplied hashes encode CRLF. Reconstruct *only* the exact historical
// bytes: any other content or mixed line endings remain a hash mismatch.
const historicalCoverageDigest='9882a572919ce942a5e7f6428b96d6630990bcef8421f36d178d76601a921e8d';
const historicalTraceDigest='374e47a906d6c9684d3a8704ea6cc5956889c6f1cd922dd7a1735351d67004cd';
export function historicalCsvBytes(raw, expectedDigest) {
  if (sha256(raw)===expectedDigest) return raw;
  const text=raw.toString('utf8');
  if (!Buffer.from(text,'utf8').equals(raw)||text.includes('\r')) return raw;
  const original=Buffer.from(text.replace(/\n/g,'\r\n'),'utf8');
  return sha256(original)===expectedDigest?original:raw;
}

export function sourceSnapshot() {
  const registryBytes=readFileSync(registryPath);
  const coverageBytes=historicalCsvBytes(readFileSync(coveragePath),historicalCoverageDigest);
  const traceBytes=historicalCsvBytes(readFileSync(tracePath),historicalTraceDigest);
  const pdfInventory=dataFiles(sourceDir);
  return buildAudit({
    registry:JSON.parse(registryBytes.toString('utf8')),
    coverage:parseCsv(coverageBytes.toString('utf8')),
    traceability:parseCsv(traceBytes.toString('utf8')),
    pdfInventory,
    datasetHashes:{
      evidenceRegistry:sha256(registryBytes),
      clinicalCoverageMatrix:sha256(coverageBytes),
      ruleTraceability:sha256(traceBytes)
    }
  });
}

export function runAudit(mode='--check') {
  if(!['--check','--write'].includes(mode)) throw new Error('Usage: node clinical-evidence-audit.mjs --check|--write');
  const report=sourceSnapshot();
  const outputs={
    'audit.json':JSON.stringify(report,null,2)+'\n',
    'audit.csv':renderAuditCsv(report),
    'audit.md':renderAuditMarkdown(report),
  };
  if(mode==='--write') mkdirSync(reportDir,{recursive:true});
  for(const [name,data] of Object.entries(outputs)){
    const filename=join(reportDir,name);
    if(mode==='--check'){
      if(!existsSync(filename) || readFileSync(filename,'utf8')!==data) throw new Error(`Evidence audit source or report changed: ${name}. Independent review required; do not silently update baseline.`);
    } else writeFileSync(filename,data,'utf8');
  }
  return report.summary;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try { const summary=runAudit(process.argv[2]); console.log('NOACare OFFLINE EVIDENCE INVENTORY PASSED',JSON.stringify(summary)); }
  catch(error) { console.error('EVIDENCE INVENTORY NOT VERIFIED:',error.message);process.exitCode=1; }
}
