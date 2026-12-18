const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "NOACare-local-transaction-integration-key";

const pool = require("../config/db");
const patientRoutes = require("../routes/patients");
const app = express();
app.use(express.json());
app.use("/api/patients", patientRoutes);

const registration = { patientCode: "SYNTH-1", patientData: { age: 68 }, regulatoryRegion: "EU" };
const token = jwt.sign({ sub: "123", role: "pharmacist", tokenVersion: 0 }, process.env.JWT_SECRET, {
  issuer: "NOACare", audience: "NOACare-API", expiresIn: "1m"
});
const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

test("authenticated patient write failures remain atomic and return stable JSON", async (t) => {
  const originalConnect = pool.connect;
  const originalQuery = pool.query;
  // Auth is exercised with a real JWT and synthetic active account; database
  // operations are injected, and no connection leaves this test process.
  pool.query = async () => ({ rowCount: 1, rows: [{ id: "123", account_status: "active", token_version: 0 }] });
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    pool.connect = originalConnect;
    pool.query = originalQuery;
    await new Promise(resolve => server.close(resolve));
  });
  await new Promise(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/patients`;
  const request = (path, method, body) => fetch(`${base}${path}`, {
    method, headers, body: JSON.stringify(body)
  });

  await t.test("connection acquisition failure cannot escape the JSON route contract", async () => {
    pool.connect = async () => { throw new Error("Synthetic unavailable database"); };
    const response = await request("/", "POST", registration);
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { success: false, message: "Unable to register patient. Please try again." });
  });

  await t.test("a failed rollback discards the connection and preserves the JSON error", async () => {
    const rollbackFailure = new Error("Synthetic rollback failure");
    let discarded;
    pool.connect = async () => ({
      query: async sql => {
        if (sql === "BEGIN") return {};
        if (sql === "ROLLBACK") throw rollbackFailure;
        throw new Error("Synthetic insert failure");
      },
      release: error => { discarded = error; }
    });
    const response = await request("/", "POST", registration);
    assert.equal(response.status, 500);
    assert.equal((await response.json()).success, false);
    assert.equal(discarded, rollbackFailure);
  });

  await t.test("demographic edit resets the workflow and invalidates stale renal results", async () => {
    let write;
    pool.connect = async () => ({
      query: async (sql, args) => {
        if (sql.startsWith("SELECT")) return { rowCount: 1, rows: [{status:"draft",version:2,
          prior_lab:{serumCreatinine:1,crcl:80,platelets:250,renalSpecialistReviewStatus:"DOCUMENTED"}}] };
        if (sql.startsWith("UPDATE assessments")) write = [sql,JSON.parse(args[0])];
        return {rowCount:1,rows:[{id:7}]};
      }, release:()=>{}
    });
    const response = await request("/7/assessment/9","PATCH",{...registration,expectedVersion:2,
      patientData:{creatinine:"1.5",creatinineUnit:"µmol/L",creatinineRaw:"132.6"}});
    assert.equal(response.status,200);
    assert.match(write[0],/current_step = 2/);
    assert.deepEqual(write[1].laboratoryVitals,{serumCreatinine:"1.5",serumCreatinineRaw:"132.6",
      serumCreatinineUnit:"µmol/L",platelets:250,renalSpecialistReviewStatus:"NOT_DOCUMENTED"});
  });

  await t.test("a zero-row draft update rolls back the already updated patient", async () => {
    const queries = [];
    let released = false;
    pool.connect = async () => ({
      query: async sql => {
        queries.push(sql);
        if (sql.startsWith("SELECT")) return { rowCount: 1, rows: [{ status: "draft", version: 2 }] };
        if (sql.startsWith("UPDATE patients")) return { rowCount: 1, rows: [{ id: 7 }] };
        if (sql.startsWith("UPDATE assessments")) return { rowCount: 0, rows: [] };
        return {};
      },
      release: () => { released = true; }
    });
    const response = await request("/7/assessment/9", "PATCH", { ...registration, expectedVersion: 2 });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, "ASSESSMENT_VERSION_CONFLICT");
    assert.equal(queries.at(-1), "ROLLBACK");
    assert.ok(!queries.includes("COMMIT"));
    assert.equal(released, true);
  });

  await t.test("completion query locks both records and enforces active patient ownership", async () => {
    const queries = [];
    pool.connect = async () => ({
      query: async (sql, values) => {
        queries.push(sql);
        if (sql.startsWith("SELECT")) {
          assert.match(sql, /JOIN patients p ON p\.id = a\.patient_id AND p\.professional_id = a\.professional_id/);
          assert.match(sql, /p\.archived_at IS NULL/);
          assert.match(sql, /FOR UPDATE OF p, a/);
          assert.deepEqual(values, ["9", "123"]);
          return { rowCount: 0, rows: [] };
        }
        return {};
      },
      release: () => {}
    });
    const response = await request("/assessment/9/complete", "PATCH", { expectedVersion: 2 });
    assert.equal(response.status, 404);
    assert.equal((await response.json()).success, false);
    assert.equal(queries.at(-1), "ROLLBACK");
    assert.ok(!queries.some(sql => sql.startsWith("UPDATE")));
  });

  await t.test("dashboard counters use the same active and owner-scoped rows as the patient list", async () => {
    const queries = [];
    pool.query = async (sql, values) => {
      if (!sql.includes("FROM patients p")) {
        assert.ok(!sql.includes("FROM assessments"));
        return { rowCount: 1, rows: [{ id: "123", account_status: "active", token_version: 0 }] };
      }
      queries.push(sql);
      assert.deepEqual(values, ["123"]);
      assert.match(sql, /p\.professional_id = \$1/);
      assert.match(sql, /p\.archived_at IS NULL/);
      assert.match(sql, /a\.professional_id = p\.professional_id/);
      return { rows: [
        { id: "1", assessment_count: 3, draft_assessment_count: 1, completed_assessment_count: 2 },
        { id: "2", assessment_count: 1, draft_assessment_count: 1, completed_assessment_count: 0 },
      ] };
    };
    const response = await fetch(base, { headers });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true, count: 2,
      patients: [{ id: "1", assessment_count: 3 }, { id: "2", assessment_count: 1 }],
      summary: { total_assessments: 4, draft_assessments: 2, completed_assessments: 2 }
    });
    assert.equal(queries.length, 1);
  });

  await t.test("completion rejects malformed lab and medication data without changing the draft", async () => {
    const queries = [];
    const patientData = {
      patientId: "SYNTHETIC", age: 65, sex: "male", height: 170, weight: 70,
      regulatoryRegion: "EU",
      clinicalInfo: { indication: "NVAF", treatmentStatus: "Newly diagnosed", activeMajorBleeding: "No" },
      laboratoryVitals: { serumCreatinine: true, activeBleeding: "No" },
      medicationDetails: {
        noacUnderAssessment: "Apixaban", isSwitching: "No", medicationReviewCompleted: true,
        medicationReconciliationStatus: "EMPTY_CONFIRMED", medications: [{ name: "Synthetic medicine" }]
      }
    };
    pool.connect = async () => ({
      query: async sql => {
        queries.push(sql);
        if (sql.startsWith("SELECT")) {
          return { rowCount: 1, rows: [{ status: "draft", version: 2, current_step: 5, patient_data: patientData }] };
        }
        return {};
      },
      release: () => {}
    });
    const response = await request("/assessment/9/complete", "PATCH", { expectedVersion: 2 });
    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.equal(payload.code, "ASSESSMENT_COMPLETION_VALIDATION_FAILED");
    assert.equal(payload.errors.length, 2);
    assert.ok(payload.errors.some(error => /serum creatinine/.test(error)));
    assert.ok(payload.errors.some(error => /medication list/.test(error)));
    assert.equal(queries.at(-1), "ROLLBACK");
    assert.ok(!queries.some(sql => sql === "COMMIT" || sql.startsWith("UPDATE")));
  });

  await t.test("a reset draft must save clinical information and labs before saving medications or completing", async () => {
    let currentStep = 2;
    let version = 3;
    pool.query = async (sql, values) => {
      if (!sql.includes("UPDATE assessments")) {
        return { rowCount: 1, rows: [{ id: "123", account_status: "active", token_version: 0 }] };
      }
      const next = Number(sql.match(/current_step = (\d)/)[1]);
      if (next > 3) assert.match(sql, new RegExp("current_step >= " + (next - 1)));
      if ((next > 3 && currentStep < next - 1) || values[4] !== version) return { rowCount: 0, rows: [] };
      currentStep = next;
      return { rowCount: 1, rows: [{ id: "9", current_step: currentStep, version: ++version }] };
    };
    const queries = [];
    pool.connect = async () => ({
      query: async sql => {
        queries.push(sql);
        if (sql.startsWith("SELECT")) {
          assert.match(sql, /a\.current_step/);
          return { rowCount: 1, rows: [{ status: "draft", version, current_step: currentStep }] };
        }
        return {};
      },
      release: () => {}
    });
    const step = (suffix, key) => request(`/assessment/9${suffix}`, "PATCH", {
      [key]: { synthetic: true }, expectedVersion: version, regulatoryRegion: "EU"
    });
    assert.equal((await step("/laboratory", "laboratoryVitals")).status, 409);
    assert.equal((await step("/medications", "medicationDetails")).status, 409);
    const completion = await request("/assessment/9/complete", "PATCH", { expectedVersion: version });
    assert.equal(completion.status, 409);
    assert.equal((await completion.json()).code, "ASSESSMENT_STEPS_INCOMPLETE");
    assert.equal(queries.at(-1), "ROLLBACK");
    assert.ok(!queries.some(sql => sql.startsWith("UPDATE")));
    assert.equal((await step("", "clinicalInfo")).status, 200);
    assert.equal((await step("/medications", "medicationDetails")).status, 409);
    assert.equal((await step("/laboratory", "laboratoryVitals")).status, 200);
    assert.equal((await step("/medications", "medicationDetails")).status, 200);
  });

  await t.test("direct draft retrieval and step saves consistently scope the active parent", async () => {
    const captured = [];
    pool.query = async (sql, values) => {
      if (!sql.includes("assessments")) {
        return { rowCount: 1, rows: [{ id: "123", account_status: "active", token_version: 0 }] };
      }
      captured.push(sql);
      assert.match(sql, /p\.archived_at IS NULL/);
      assert.ok(values.includes("123"));
      return { rowCount: 0, rows: [] };
    };
    const response = await fetch(`${base}/assessment/9`, { headers });
    assert.equal(response.status, 404);
    for (const [suffix, field] of [["", "clinicalInfo"], ["/laboratory", "laboratoryVitals"], ["/medications", "medicationDetails"]]) {
      const update = await request(`/assessment/9${suffix}`, "PATCH", {
        [field]: { synthetic: true }, expectedVersion: 2, regulatoryRegion: "EU"
      });
      assert.equal(update.status, 409, JSON.stringify(await update.json()));
    }
    assert.equal(captured.length, 4);
  });
});
