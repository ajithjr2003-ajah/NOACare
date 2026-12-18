const test = require("node:test");
const assert = require("node:assert/strict");
const { logSafeError } = require("../security/safeLogger");

test("safe logger does not emit raw error messages or stack traces", () => {
  const original = console.error;
  const captured = [];

  console.error = (...args) => captured.push(args);

  try {
    const error = new Error("SENSITIVE_DATABASE_PASSWORD patient details");
    error.code = "23505";
    logSafeError("PATIENT_SAVE_ERROR", error);
  } finally {
    console.error = original;
  }

  assert.equal(captured.length, 1);

  const output = JSON.stringify(captured);
  assert.equal(output.includes("SENSITIVE_DATABASE_PASSWORD"), false);
  assert.equal(output.includes("patient details"), false);
  assert.equal(output.includes("stack"), false);
  assert.equal(output.includes("23505"), true);
  assert.equal(output.includes("PATIENT_SAVE_ERROR"), true);
});

test("safe logger handles missing and malformed error metadata", () => {
  const original = console.error;
  const captured = [];

  console.error = (...args) => captured.push(args);

  try {
    logSafeError("INVALID EVENT\nWITH NEWLINE", null);
  } finally {
    console.error = original;
  }

  assert.equal(captured.length, 1);

  const output = JSON.stringify(captured);
  assert.equal(output.includes("UNCLASSIFIED_ERROR"), true);
  assert.equal(output.includes("UNCLASSIFIED"), true);
});

test("safe logger preserves valid event labels ending in a colon", () => {
  const original = console.error;
  const captured = [];

  console.error = (...args) => captured.push(args);

  try {
    logSafeError("ACCOUNT VERIFICATION DECISION ERROR:", new Error("Sensitive detail"));
  } finally {
    console.error = original;
  }

  assert.equal(captured.length, 1);

  const output = JSON.stringify(captured);
  assert.equal(output.includes("ACCOUNT VERIFICATION DECISION ERROR:"), true);
  assert.equal(output.includes("UNCLASSIFIED_ERROR"), false);
  assert.equal(output.includes("Sensitive detail"), false);
});