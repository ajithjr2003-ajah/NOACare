import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("./noacClinicalRuleAdapter.js", import.meta.url), "utf8");
const start = source.indexOf("else if (selectedDrug === 'dabigatran')");
const end = source.indexOf("else if (selectedDrug === 'edoxaban')", start);
const branch = source.slice(start, end);
assert.ok(start >= 0 && end > start, "Dabigatran adapter branch exists");
for (const expression of [
  /liverDisease,/,
  /liverDiseaseExpectedImpactOnSurvival:/,
  /medicationReconciliationStatus:\s*reconStatus/,
  /unresolvedMedicationCount/,
  /altUpperLimitNormal:/,
  /astUpperLimitNormal:/,
  /severeHypersensitivity:/,
  /weightKg:\s*patient\.weight/
]) {
  assert.match(branch, expression);
}
assert.match(source, /function countUnresolvedMedicationEntries/);
console.log("PASS: liver disease, hypersensitivity, weight, reconciliation and unresolved ingredients reach Dabigatran engine.");
