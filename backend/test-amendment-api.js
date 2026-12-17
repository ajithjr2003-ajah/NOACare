
const readline = require("readline");

const API = "http://localhost:5000/api";
const patientId = "6";
const sourceAssessmentId = "4";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function ask(question) {
  return new Promise(resolve => rl.question(question, resolve));
}

async function run() {
  try {
    const token = (await ask("Paste your NOACare JWT token locally: ")).trim();

    if (!token) throw new Error("Token is required.");

    const headers = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    };

    async function request(url, options = {}) {
      const response = await fetch(url, {
        ...options,
        headers: { ...headers, ...options.headers }
      });

      const data = await response.json();
      return { status: response.status, data };
    }

    function check(name, passed, details = "") {
      console.log(`${passed ? "PASS" : "FAIL"}: ${name}`);
      if (details) console.log(`      ${details}`);
      return passed;
    }

    console.log("\n--- NOACare Amendment API Tests ---\n");

    // 1. Retrieve baseline profile
    const before = await request(
      `${API}/patients/profile/${patientId}`
    );

    if (before.status !== 200 || !before.data.success) {
      throw new Error("Could not retrieve baseline patient profile.");
    }

    const original = before.data.assessments.find(
      a => String(a.id) === sourceAssessmentId
    );

    if (!original || original.status !== "completed") {
      throw new Error("Source assessment is not a completed assessment.");
    }

    check("Patient profile retrieval", true);
    check("Source assessment is completed", true);

    const originalSnapshot = JSON.stringify(original);

    // 2. Invalid input must be rejected
    const invalid = await request(
      `${API}/patients/${patientId}/corrections`,
      {
        method: "POST",
        body: JSON.stringify({
          sourceAssessmentId,
          reason: "",
          details: ""
        })
      }
    );

    check(
      "Invalid correction rejected with HTTP 400",
      invalid.status === 400,
      `Received HTTP ${invalid.status}`
    );

    if (invalid.status !== 400) {
      throw new Error("Invalid input validation test failed.");
    }

    // 3. Create a clearly labelled test amendment
    const marker = `NOACARE AUTOMATED TEST ${new Date().toISOString()}`;

    const created = await request(
      `${API}/patients/${patientId}/corrections`,
      {
        method: "POST",
        body: JSON.stringify({
          sourceAssessmentId,
          reason: "Automated software test - synthetic record",
          details: marker
        })
      }
    );

    if (created.status !== 201 || !created.data.correction?.id) {
      throw new Error(
        `Amendment creation failed: ${JSON.stringify(created.data)}`
      );
    }

    const amendmentId = created.data.correction.id;

    check(
      "Amendment creation",
      true,
      `Amendment ID: ${amendmentId}`
    );

    // 4. Retrieve profile again to verify persistence
    const after = await request(
      `${API}/patients/profile/${patientId}`
    );

    if (after.status !== 200 || !after.data.success) {
      throw new Error("Could not retrieve profile after amendment.");
    }

    const savedAmendment = after.data.corrections.find(
      c => String(c.id) === String(amendmentId)
    );

    check(
      "Amendment persisted in patient history",
      Boolean(savedAmendment)
    );

    check(
      "Amendment linked to correct assessment",
      Boolean(savedAmendment) &&
        String(savedAmendment.source_assessment_id) === sourceAssessmentId
    );

    check(
      "Test details persisted",
      savedAmendment?.correction_data?.details === marker
    );

    // 5. Confirm original assessment was not changed
    const originalAfter = after.data.assessments.find(
      a => String(a.id) === sourceAssessmentId
    );

    check(
      "Original completed assessment unchanged",
      Boolean(originalAfter) &&
        JSON.stringify(originalAfter) === originalSnapshot
    );

    console.log("\n--- Test Complete ---");
    console.log("Patient ID:", patientId);
    console.log("Source Assessment ID:", sourceAssessmentId);
    console.log("Test Amendment ID:", amendmentId);
    console.log(
      "The test amendment remains in Neon as a labelled test record."
    );

  } catch (error) {
    console.error("\nTEST ERROR:", error.message);
  } finally {
    rl.close();
  }
}

run();
