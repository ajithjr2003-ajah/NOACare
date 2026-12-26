import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  DRUGS,REGIONS, parseCsv,validateRegistryRecord,buildAudit,renderAuditCsv,
  renderAuditMarkdown,sourceSnapshot,runAudit,sha256,historicalCsvBytes
} from '../scripts/clinical-evidence-audit.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const csvFile=resolve(root,'pilot/evidence/NOACare_12_Drug_Region_Clinical_Coverage.csv');
const traceFile=resolve(root,'pilot/evidence/NOACare_Clinical_Evidence_Traceability.csv');
const registryFile=resolve(root,'frontend/NOACare_Evidence_References/clinical_evidence_registry.json');
const coverage=()=>parseCsv(readFileSync(csvFile,'utf8'));
const traceability=()=>parseCsv(readFileSync(traceFile,'utf8'));
const registry=()=>JSON.parse(readFileSync(registryFile,'utf8'));
const sampleDocuments=[{filename:'India_Label.pdf',sha256:sha256('fixture')}];
const sampleInput=()=>({coverage:coverage(),traceability:traceability(),registry:registry(),pdfInventory:sourceSnapshot().fileInventory,datasetHashes:{fixture:'hash'}});

test('Update24: CSV parser preserves quoted comma, newline, escaped quote and CRLF',()=>{
  assert.deepEqual(parseCsv('A,B\r\n"a,b","line 1\nline ""2"""\r\n'),[{A:'a,b',B:'line 1\nline "2"'}]);
});
test('Update24: parser refuses truncated quoted field and variable column counts',()=>{
  assert.throws(()=>parseCsv('a,b\n"broken'),/Unterminated/);
  assert.throws(()=>parseCsv('a,b\n1'),/column mismatch/);
  assert.throws(()=>parseCsv('a,a\n1,2'),/Duplicate CSV header/);
});
test('Update24: exactly 12 unique drug-region profiles and all independently unapproved',()=>{
  const a=sourceSnapshot();
  assert.equal(a.matrix.length,DRUGS.length*REGIONS.length);
  assert.equal(a.summary.independentlyValidatedProfiles,0);
  assert.ok(a.matrix.every(p=>p.needsExpertReview && p.independentClinicalValidationAttested===false));
  assert.equal(a.summary.clinicalRelease,'NOT_AUTHORIZED');
});
test('Update24: source inventory includes real SHA256 for every PDF but never calls a source current',()=>{
  const a=sourceSnapshot();
  assert.ok(a.fileInventory.length>0);
  assert.ok(a.fileInventory.every(f=>/^[a-f\d]{64}$/.test(f.sha256)));
  assert.ok(a.limitations.some(l=>l.includes('not the accuracy')));
});
test('Update24: no India source can be inferred from the mislabelled US Xarelto/Pradaxa uploads',()=>{
  const a=sourceSnapshot();
  const inR=a.matrix.find(x=>x.region==='INDIA'&&x.drug==='rivaroxaban');
  assert.equal(inR.sourceRegistry.length,1);
  assert.equal(inR.sourceRegistry[0].eligibleForRegionSourceInventory,false);
  assert.ok(a.matrix.find(x=>x.region==='INDIA'&&x.drug==='dabigatran').sourceRegistry.some(x=>!x.eligibleForRegionSourceInventory));
});
test('Update24: India edoxaban missing evidence remains an explicit gap, never treated as a PDF',()=>{
  const a=sourceSnapshot();
  const ed=a.matrix.find(x=>x.region==='INDIA'&&x.drug==='edoxaban');
  assert.ok(ed.sourceRegistry.some(x=>x.document===null && !x.eligibleForRegionSourceInventory));
});
test('Update24: validates actual clinical matrix and rejects duplicate drug-region pair',()=>{
  const input=sampleInput();
  input.coverage[1]={...input.coverage[0]};
  assert.throws(()=>buildAudit(input),/Duplicate clinical coverage profile/);
});
test('Update24: rejects clinical coverage matrix with an omitted drug-region pair',()=>{
  const input=sampleInput();input.coverage.pop();
  assert.throws(()=>buildAudit(input),/12 unique drug-region rows/);
});
test('Update24: rejects bogus region or unknown NOAC',()=>{
  const input=sampleInput();input.coverage[0].Region='AUSTRALIA';
  assert.throws(()=>buildAudit(input),/Unsupported clinical coverage/);
});
test('Update24: rejects empty or duplicate traceability identifiers',()=>{
  const input=sampleInput();input.traceability[1]['Rule identifier']=input.traceability[0]['Rule identifier'];
  assert.throws(()=>buildAudit(input),/Duplicate or blank traceability/);
});
test('Update24: rejects registry IDs repeated across separate documents',()=>{
  const input=sampleInput();input.registry.records[1].id=input.registry.records[0].id;
  assert.throws(()=>buildAudit(input),/Duplicate source registry ID/);
});
test('Update24: registry path traversal and unlisted clinical PDFs fail closed',()=>{
  const simple={id:'TEST',drug:'apixaban',jurisdiction:'INDIA',verification_status:'SOURCE_IDENTIFIED',document:'India_Label.pdf'};
  assert.equal(validateRegistryRecord(simple,new Set(['India_Label.pdf'])).eligibleForRegionSourceInventory,true);
  for(const doc of ['../India_Label.pdf','/tmp/India_Label.pdf','x.pdf/../India_Label.pdf','missing.pdf','not-a-pdf.md',[]]){
    assert.throws(()=>validateRegistryRecord({...simple,document:doc},new Set(['India_Label.pdf'])),/Missing, unsafe or unlisted/);
  }
});
test('Update24: mismatched source status stays unusable even with file present',()=>{
  const base={id:'TEST',drug:'rivaroxaban',jurisdiction:'INDIA',document:'India_Label.pdf'};
  for(const status of ['INDIAN_PRODUCT_PI_NOT_PRESENT_IN_CURRENT_UPLOAD','US_FDA_LABEL_NOT_INDIAN_PRODUCT_INFORMATION','EVIDENCE_GAP_MANUAL_REVIEW_ONLY']){
    assert.equal(validateRegistryRecord({...base,verification_status:status},new Set(['India_Label.pdf'])).eligibleForRegionSourceInventory,false);
  }
});
test('Update24: audit summary does not conflate documentary traceability and validated clinical decision',()=>{
  const a=sourceSnapshot();
  assert.equal(a.summary.directlyScopedTraceabilityRows,9);
  assert.ok(a.matrix.some(p=>p.directlyScopedRuleIdentifiers.length===0));
  assert.ok(a.matrix.every(p=>p.independentClinicalValidationAttested===false));
});
test('Update24: CSV output escapes clinical descriptions and prints twelve profile rows',()=>{
  const a=sourceSnapshot();const rows=parseCsv(renderAuditCsv(a));
  assert.equal(rows.length,12);
  assert.ok(rows.every(r=>r['Independent validation attested']==='NO'));
});
test('Update24: evidence checklist and limitations are present',()=>{
  const md=renderAuditMarkdown(sourceSnapshot());
  assert.match(md,/NOT CLINICALLY VALIDATED/);
  assert.match(md,/current regulatory authorization/);
  assert.match(md,/Reconcile DDI and transition/);
});
test('Update24: LF checkout may reconstruct only the exact pinned CRLF CSV bytes',()=>{
  const original=Buffer.from('a,b\r\n1,2\r\n');
  const digest=sha256(original);
  assert.deepEqual(historicalCsvBytes(original,digest),original);
  assert.deepEqual(historicalCsvBytes(Buffer.from('a,b\n1,2\n'),digest),original);
  for(const changed of ['a,b\n1,3\n','a,b\r\n1,2\n','a,b\r1,2\r']) {
    const bytes=Buffer.from(changed);
    assert.deepEqual(historicalCsvBytes(bytes,digest),bytes);
    assert.notEqual(sha256(bytes),digest);
  }
});
test('Update24: committed evidence report matches exact user-supplied dataset hashes',()=>{
  assert.equal(runAudit('--check').drugRegionProfiles,12);
});
test('Update24: output CLI mode defaults to check and refuses unknown mode',()=>{
  assert.throws(()=>runAudit('--accept-unreviewed'),/Usage/);
  assert.equal(sourceSnapshot().summary.databaseE2E,'NOT_EXECUTED_BY_THIS_AUDIT');
});
