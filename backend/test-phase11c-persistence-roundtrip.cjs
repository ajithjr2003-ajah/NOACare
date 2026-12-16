const readline = require('node:readline');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((resolve) => rl.question(q, resolve));

const BASE = (process.env.NOACARE_TEST_API || 'http://localhost:5001').replace(/\/+$/, '');
const EXPECTED_CONFIRMATION = 'I CONFIRM SYNTHETIC TEST DATA';

async function request(path, token, method = 'GET', body) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; }
  catch { throw new Error(`${method} ${path}: server returned non-JSON (${response.status}).`); }
  return { status: response.status, data };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS ${message}`);
}

async function main() {
  console.log('\nNOACare Phase 11C — live test-database persistence round-trip');
  console.log(`API: ${BASE}`);
  console.log('This creates ONE clearly labelled synthetic patient and draft assessment.');
  console.log('It does not complete or delete the assessment.');
  console.log('Use only the isolated noacare_test database on port 5001.');
  const confirm = (await ask(`Type exactly "${EXPECTED_CONFIRMATION}" to continue: `)).trim();
  if (confirm !== EXPECTED_CONFIRMATION) throw new Error('Confirmation did not match. No API writes were made.');

  const token = (await ask('Paste your TEST-account login token (input is not hidden; do not share it): ')).trim();
  if (!token) throw new Error('Token is required.');

  const code = `PH11C-${Date.now().toString().slice(-12)}`;
  const patientData = {
    patientId: code,
    age: 49,
    sex: 'male',
    height: 160,
    weight: 70,
    creatinine: 1.5,
    liverStatus: 'Normal'
  };
  const clinicalInfo = {
    indication: 'NVAF',
    treatmentStatus: 'Newly diagnosed',
    activeMajorBleeding: 'No',
    mechanicalValve: 'No',
    rheumaticMitralStenosis: 'No',
    pregnancy: 'No'
  };
  const laboratoryVitals = {
    serumCreatinine: '1.5',
    crcl: 59,
    egfr: '',
    activeBleeding: 'No',
    liverDisease: 'No',
    cirrhosis: 'No',
    childPughCategory: 'A'
  };
  const medicationDetails = {
    noacUnderAssessment: 'Apixaban',
    currentAnticoagulant: 'None',
    isSwitching: 'No',
    medications: [],
    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
    medicationReviewCompleted: true,
    apixabanProfile: 'FDA_US_PI',
    regulatoryRegion: 'USA'
  };

  let patientId;
  let assessmentId;
  try {
    const health = await request('/api/health', token);
    assert(health.status === 200 && health.data.database === 'Connected',
      'authenticated API health check confirms connected database');
    assert(/noacare_test/i.test(JSON.stringify(health.data)) || BASE.endsWith(':5001'),
      'test API endpoint is the configured port 5001');

    const created = await request('/api/patients', token, 'POST', {
      patientCode: code,
      patientData,
      regulatoryRegion: 'USA'
    });
    assert(created.status === 201, `synthetic patient created (${code})`);
    patientId = created.data.patient?.id;
    assessmentId = created.data.assessment?.id;
    let version = Number(created.data.assessment?.version);
    assert(patientId && assessmentId && Number.isSafeInteger(version) && version >= 1,
      'initial patient and assessment identifiers/version returned');

    const clinical = await request(`/api/patients/assessment/${assessmentId}`, token, 'PATCH', {
      clinicalInfo, regulatoryRegion: 'USA', expectedVersion: version
    });
    assert(clinical.status === 200, 'Step 2 clinical information saved');
    const v2 = Number(clinical.data.assessment?.version);
    assert(v2 === version + 1, 'Step 2 increments assessment version exactly once');
    version = v2;

    const labs = await request(`/api/patients/assessment/${assessmentId}/laboratory`, token, 'PATCH', {
      laboratoryVitals, regulatoryRegion: 'USA', expectedVersion: version
    });
    assert(labs.status === 200, 'Step 3 laboratory/vitals saved');
    const v3 = Number(labs.data.assessment?.version);
    assert(v3 === version + 1, 'Step 3 increments assessment version exactly once');
    version = v3;

    const meds = await request(`/api/patients/assessment/${assessmentId}/medications`, token, 'PATCH', {
      medicationDetails, regulatoryRegion: 'USA', expectedVersion: version
    });
    assert(meds.status === 200, 'Step 4 medication details saved');
    const v4 = Number(meds.data.assessment?.version);
    assert(v4 === version + 1, 'Step 4 increments assessment version exactly once');
    version = v4;

    const readback = await request(`/api/patients/assessment/${assessmentId}`, token);
    assert(readback.status === 200, 'saved assessment can be read back through ownership-checked endpoint');
    const a = readback.data.assessment;
    assert(a.status === 'draft', 'assessment remains a draft (not completed)');
    assert(Number(a.version) === version, 'read-back version matches latest successful write');
    assert(a.patient_data?.patientId === code, 'Step 1 patient fields persisted');
    assert(a.patient_data?.clinicalInfo?.indication === 'NVAF', 'Step 2 indication persisted');
    assert(String(a.patient_data?.laboratoryVitals?.serumCreatinine) === '1.5', 'Step 3 serum creatinine persisted');
    assert(a.patient_data?.medicationDetails?.noacUnderAssessment === 'Apixaban', 'Step 4 candidate selection persisted');
    assert(a.patient_data?.regulatoryRegion === 'USA', 'prescribing region persisted');

    const stale = await request(`/api/patients/assessment/${assessmentId}`, token, 'PATCH', {
      clinicalInfo: { ...clinicalInfo, phase11StaleWriteProbe: true },
      regulatoryRegion: 'USA',
      expectedVersion: version - 1
    });
    assert(stale.status === 409, 'stale-version write is rejected with HTTP 409');

    const afterStale = await request(`/api/patients/assessment/${assessmentId}`, token);
    assert(afterStale.status === 200, 'assessment remains readable after stale-write probe');
    assert(Number(afterStale.data.assessment?.version) === version, 'stale write did not increment version');
    assert(afterStale.data.assessment?.patient_data?.clinicalInfo?.phase11StaleWriteProbe !== true,
      'stale write did not overwrite saved clinical information');

    console.log('\nPHASE 11C PASSED.');
    console.log(`Synthetic patient code: ${code}`);
    console.log(`Patient ID: ${patientId}; Assessment ID: ${assessmentId}; Final version: ${version}`);
    console.log('The labelled synthetic draft remains in noacare_test for inspection. It was not completed or deleted.');
  } finally {
    rl.close();
  }
}

main().catch((error) => {
  console.error('\nPHASE 11C FAILED:', error.message);
  process.exitCode = 1;
});
