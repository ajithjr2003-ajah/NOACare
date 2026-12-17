
require("dotenv").config();

const readline = require("readline");
const pool = require("./config/db");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function ask(question) {
  return new Promise(resolve => rl.question(question, resolve));
}

async function main() {
  const reason = "TEST ONLY - atomic valid amendment API test";
  const patientId = 1234;
  const assessmentId = 1;

  try {
    console.log("\nNOACare Atomic Amendment API Test\n");
    console.log("Patient ID:", patientId);
    console.log("Completed Assessment ID:", assessmentId);

    const token = (await ask("Paste Professional A login token locally: ")).trim();

    if (!token) {
      throw new Error("Login token is required.");
    }

    // Prevent duplicate test records.
    const existing = await pool.query(
      `SELECT id FROM assessment_amendments
       WHERE patient_id = $1
         AND source_assessment_id = $2
         AND reason = $3`,
      [patientId, assessmentId, reason]
    );

    if (existing.rowCount > 0) {
      console.log("STOP: This labelled test amendment already exists.");
      console.log("Existing amendment ID:", existing.rows[0].id);
      return;
    }

    // Capture original assessment before the API request.
    const before = await pool.query(
      `SELECT id, status, patient_data::text AS patient_data,
              updated_at
       FROM assessments
       WHERE id = $1 AND patient_id = $2`,
      [assessmentId, patientId]
    );

    if (before.rowCount !== 1 || before.rows[0].status !== "completed") {
      throw new Error("The specified assessment was not found as completed.");
    }

    console.log("PASS: Original assessment is completed.");

    // Test the actual authenticated backend endpoint.
    const response = await fetch(
      `http://localhost:5000/api/patients/${patientId}/corrections`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          sourceAssessmentId: assessmentId,
          reason,
          details: "Automated test only. Not a clinical correction."
        })
      }
    );

    const responseText = await response.text();
    console.log("\nAPI HTTP STATUS:", response.status);
    console.log("API RESPONSE:", responseText);

    if (response.status !== 201) {
      throw new Error("Expected HTTP 201 for an authorized completed assessment.");
    }

    const body = JSON.parse(responseText);
    const amendmentId = body.correction?.id;

    if (!amendmentId) {
      throw new Error("API did not return an amendment ID.");
    }

    console.log("PASS: API accepted the legitimate amendment.");

    // Verify that the exact amendment was persisted in Neon.
    const saved = await pool.query(
      `SELECT id, patient_id, source_assessment_id,
              professional_id, reason, correction_data
       FROM assessment_amendments
       WHERE id = $1
         AND patient_id = $2
         AND source_assessment_id = $3
         AND reason = $4`,
      [amendmentId, patientId, assessmentId, reason]
    );

    if (saved.rowCount !== 1) {
      throw new Error("Amendment persistence verification failed.");
    }

    console.log("PASS: Amendment persisted in Neon.");
    console.log("Amendment ID:", amendmentId);

    // Verify the original assessment was not modified.
    const after = await pool.query(
      `SELECT id, status, patient_data::text AS patient_data,
              updated_at
       FROM assessments
       WHERE id = $1 AND patient_id = $2`,
      [assessmentId, patientId]
    );

    const originalUnchanged =
      before.rows[0].status === after.rows[0].status &&
      before.rows[0].patient_data === after.rows[0].patient_data &&
      new Date(before.rows[0].updated_at).getTime() ===
        new Date(after.rows[0].updated_at).getTime();

    if (!originalUnchanged) {
      throw new Error("Original assessment changed during the test.");
    }

    console.log("PASS: Original completed assessment unchanged.");

    console.log("\nALL AUTOMATED AMENDMENT TESTS PASSED.");
    console.log("The labelled test amendment remains in Neon.");

  } catch (error) {
    console.error("\nTEST FAILED:", error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await pool.end();
  }
}

main();
