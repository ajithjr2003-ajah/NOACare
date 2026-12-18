
const readline = require("readline");

require("dotenv").config();

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

rl.question("Enter your Patient ID: ", (patientId) => {
  rl.question("Enter your DRAFT Assessment ID: ", async (assessmentId) => {
    rl.question("Paste your login token (input stays local): ", async (token) => {
      try {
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
              reason: "TEST ONLY - draft amendment security check",
              details: "TEST ONLY - this draft assessment must reject amendments."
            })
          }
        );

        console.log("\nHTTP STATUS:", response.status);
        console.log("RESPONSE:", await response.text());

        if (response.status === 404) {
          console.log("\nPASS: Draft assessment amendment was rejected.");
        } else if (response.status === 201) {
          console.log("\nFAIL: Draft assessment incorrectly accepted an amendment.");
        } else {
          console.log("\nINCONCLUSIVE: Review the response before deciding.");
        }
      } catch (error) {
        console.error("TEST ERROR:", error.message);
      } finally {
        rl.close();
      }
    });
  });
});
