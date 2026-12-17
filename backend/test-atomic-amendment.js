
require("dotenv").config();

const pool = require("./config/db");
const readline = require("readline");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function ask(question) {
  return new Promise(resolve => rl.question(question, resolve));
}

async function main() {
  try {
    console.log("\nNOACare Atomic Amendment Test\n");

    const patientId = await ask("Patient ID: ");
    const assessmentId = await ask("Completed Assessment ID: ");
    const professionalId = await ask("Professional ID (your own): ");

    if (
      !/^\d+$/.test(patientId) ||
      !/^\d+$/.test(assessmentId) ||
      !/^\d+$/.test(professionalId)
    ) {
      throw new Error("IDs must contain digits only.");
    }

    const check = await pool.query(
      `SELECT p.id, a.id AS assessment_id
       FROM patients p
       JOIN assessments a
         ON a.patient_id = p.id
        AND a.professional_id = p.professional_id
       WHERE p.id = $1
         AND a.id = $2
         AND p.professional_id = $3
         AND a.status = 'completed'
         AND p.archived_at IS NULL`,
      [patientId, assessmentId, professionalId]
    );

    if (check.rowCount !== 1) {
      console.log("STOP: Patient/assessment ownership or completed status not verified.");
      return;
    }

    console.log("PASS: Completed assessment and ownership verified.");

    const reason = "TEST ONLY - automated atomic amendment test";
    const details = "Automated test record. Not a clinical correction.";

    const inserted = await pool.query(
      `INSERT INTO assessment_amendments (
         patient_id,
         source_assessment_id,
         professional_id,
         reason,
         correction_data
       )
       SELECT p.id, a.id, p.professional_id, $3, $4::jsonb
       FROM patients p
       JOIN assessments a
         ON a.patient_id = p.id
        AND a.professional_id = p.professional_id
       WHERE p.id = $1
         AND a.id = $2
         AND p.professional_id = $5
         AND a.status = 'completed'
         AND p.archived_at IS NULL
       RETURNING id, patient_id, source_assessment_id`,
      [
        patientId,
        assessmentId,
        reason,
        JSON.stringify({ details }),
        professionalId
      ]
    );

    if (inserted.rowCount !== 1) {
      throw new Error("Atomic insertion did not create exactly one record.");
    }

    console.log("PASS: Valid completed-assessment amendment inserted.");
    console.log("Test Amendment ID:", inserted.rows[0].id);

    const verify = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM assessment_amendments
       WHERE id = $1
         AND patient_id = $2
         AND source_assessment_id = $3
         AND professional_id = $4
         AND reason = $5`,
      [
        inserted.rows[0].id,
        patientId,
        assessmentId,
        professionalId,
        reason
      ]
    );

    console.log(
      verify.rows[0].count === 1
        ? "PASS: Amendment persisted correctly."
        : "FAIL: Amendment persistence verification failed."
    );

    console.log("\nTest complete.");
    console.log("The labelled test amendment remains in Neon.");
  } catch (error) {
    console.error("TEST ERROR:", error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await pool.end();
  }
}

main();
