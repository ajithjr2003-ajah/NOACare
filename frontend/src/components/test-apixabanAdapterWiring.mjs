import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("adapter passes reconciliation status and unresolved count to Apixaban", async () => {
  const source = await readFile(new URL("./noacClinicalRuleAdapter.js", import.meta.url), "utf8");
  const start = source.indexOf("if (selectedDrug === 'apixaban')");
  const end = source.indexOf("else if (selectedDrug === 'dabigatran')", start);
  const branch = source.slice(start, end);
  assert.ok(start >= 0 && end > start, "Apixaban adapter branch exists");
  assert.match(branch, /medicationReconciliationStatus:\s*reconStatus/);
  assert.match(branch, /unresolvedMedicationCount/);
  assert.match(branch, /regionalApixabanProfile/);
  assert.match(branch, /FDA_US_PI/);
  assert.match(branch, /EMA_EU_PI/);
});
