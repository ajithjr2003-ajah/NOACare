import assert from "node:assert/strict";
import {
  evaluateDabigatranRules,
  getDabigatranInteractions,
  DABIGATRAN_RULE_VERSION
} from "../clinicalRules/dabigatranRules.js";

const base = { age: 66, region: "EU", indication: "NVAF", crcl: 72, medications: [], medicationReconciliationStatus: "EMPTY_CONFIRMED" };
const codes = (result) => result.flags.map((flag) => flag.code);
const run = (overrides = {}) => {
  const meds = Object.prototype.hasOwnProperty.call(overrides, "medications") ? overrides.medications : base.medications;
  const inferredStatus = meds.length === 0 ? "EMPTY_CONFIRMED" : "COMPLETE";
  return evaluateDabigatranRules({ ...base, medicationReconciliationStatus: inferredStatus, ...overrides });
};

{
  const result = run({ region: "INDIA" });
  assert.ok(codes(result).includes("INDIA_PRADAXA_SOURCE_VERIFICATION_PENDING"));
  assert.equal(result.doseGenerated, false);
  console.log("PASS: India remains manual-verification-only");
}
{
  const result = run({ region: "EU", crcl: 29 });
  assert.ok(codes(result).includes("EU_CRCL_BELOW_30"));
  assert.equal(result.status, "BLOCK_AND_CLINICIAN_REVIEW");
  console.log("PASS: EU CrCl below 30 mL/min blocks routine pathway");
}
{
  const result = run({ region: "EU", medications: ["dronedarone"] });
  assert.ok(codes(result).includes("EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR"));
  assert.equal(result.status, "BLOCK_AND_CLINICIAN_REVIEW");
  console.log("PASS: EU contraindicated strong P-gp inhibitor is blocked");
}
{
  const result = run({ region: "EU", medications: ["glecaprevir/pibrentasvir fixed-dose combination"] });
  assert.ok(codes(result).includes("EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR"));
  console.log("PASS: EU glecaprevir plus pibrentasvir combination is detected");
}
{
  const result = run({ region: "EU", medications: ["amiodarone"] });
  assert.ok(!codes(result).includes("EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR"));
  assert.ok(codes(result).includes("PGP_INHIBITOR"));
  console.log("PASS: EU amiodarone is reviewed but not misclassified as contraindicated");
}
{
  const result = run({ region: "USA", indication: "NVAF", crcl: 40, medications: ["dronedarone"] });
  assert.ok(codes(result).includes("US_NVAF_SPECIFIC_PGP_PATHWAY"));
  console.log("PASS: US NVAF dronedarone renal interaction pathway");
}
{
  const result = run({ region: "USA", indication: "DVT", crcl: 45, medications: ["verapamil"] });
  assert.ok(codes(result).includes("US_VTE_PGP_RENAL_RESTRICTION"));
  console.log("PASS: US VTE P-gp inhibitor restriction below CrCl 50");
}
{
  const result = run({ region: "EU", age: 81, indication: "NVAF" });
  assert.ok(codes(result).includes("EU_NVAF_AGE_80_PLUS_110MG_CONSIDERATION"));
  assert.equal(result.doseGenerated, false);
  console.log("PASS: EU NVAF age 80+ review flag without dose generation");
}
{
  const result = run({ region: "EU", age: 77, indication: "NVAF" });
  assert.ok(codes(result).includes("EU_NVAF_AGE_75_TO_79_INDIVIDUAL_ASSESSMENT"));
  console.log("PASS: EU NVAF age 75-79 individual assessment flag");
}
{
  const result = run({ region: "EU", medications: ["verapamil"] });
  assert.ok(codes(result).includes("EU_NVAF_VERAPAMIL_110MG_CONSIDERATION"));
  console.log("PASS: EU NVAF verapamil consideration");
}
{
  const result = run({ region: "EU", liverDiseaseExpectedImpactOnSurvival: true });
  assert.ok(codes(result).includes("EU_HEPATIC_DISEASE_CONTRAINDICATION"));
  assert.equal(result.status, "BLOCK_AND_CLINICIAN_REVIEW");
  console.log("PASS: explicit EU survival-impacting liver disease blocks");
}
{
  const result = run({ region: "USA", liverDisease: "Yes" });
  assert.ok(!codes(result).includes("EU_HEPATIC_DISEASE_CONTRAINDICATION"));
  assert.ok(!codes(result).includes("INDIA_LIVER_DISEASE_SURVIVAL_IMPACT"));
  console.log("PASS: India/EU hepatic contraindication wording is not leaked into the US profile");
}
{
  const result = run({ region: "EU", liverDisease: "Unknown" });
  assert.ok(codes(result).includes("HEPATIC_STATUS_UNKNOWN"));
  console.log("PASS: unknown hepatic status remains a review requirement");
}
{
  const result = run({ region: "USA", severeHypersensitivity: true });
  assert.ok(codes(result).includes("DABIGATRAN_SERIOUS_HYPERSENSITIVITY"));
  assert.equal(result.status, "BLOCK_AND_CLINICIAN_REVIEW");
  console.log("PASS: serious dabigatran hypersensitivity is blocked");
}
{
  const result = run({ unresolvedMedicationCount: 2 });
  assert.ok(codes(result).includes("UNRESOLVED_MEDICATION_INGREDIENTS"));
  assert.equal(result.status, "MANUAL_REVIEW_REQUIRED");
  console.log("PASS: unresolved RxNorm ingredient count requires manual review");
}
{
  const result = run({ indication: "LVT" });
  assert.ok(codes(result).includes("LVT_SPECIALIST_REVIEW"));
  assert.equal(result.doseGenerated, false);
  console.log("PASS: LVT remains specialist-review-only");
}
{
  const interactions = getDabigatranInteractions([{}, { name: "aspirin" }]);
  assert.equal(interactions.unparsedItems.length, 1);
  const result = run({ medications: [{}, { name: "aspirin" }] });
  assert.ok(codes(result).includes("UNPARSED_MEDICATION_ITEMS"));
  console.log("PASS: unparsed medication entries require reconciliation");
}
{
  const result = run({ region: "EU", medications: ["glecaprevir"] });
  assert.ok(codes(result).includes("EU_GLECAPREVIR_PIBRENTASVIR_IDENTITY_UNCONFIRMED"));
  assert.ok(!codes(result).includes("EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR"));
  console.log("PASS: individual glecaprevir without confirmed fixed-dose combination triggers review, not block");
}
{
  const result = run({ region: "EU", medications: ["glecaprevir/pibrentasvir fixed-dose combination"] });
  assert.ok(codes(result).includes("EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR"));
  console.log("PASS: named glecaprevir/pibrentasvir fixed-dose combination is blocked in EU");
}
{
  const result = run({ region: "EU", medications: [{ name: "ketoconazole cream", route: "topical" }] });
  assert.ok(!codes(result).includes("EU_CONTRAINDICATED_STRONG_PGP_INHIBITOR"));
  console.log("PASS: topical ketoconazole is not misclassified as systemic contraindicated treatment");
}
{
  const result = run({ region: "EU", liverDisease: "Yes", liverDiseaseExpectedImpactOnSurvival: "Yes" });
  assert.ok(codes(result).includes("EU_HEPATIC_DISEASE_CONTRAINDICATION"));
  console.log("PASS: EU liver disease expected to affect survival triggers contraindication");
}
{
  const result = run({ region: "EU", alt: 95, altUpperLimitNormal: 40, ast: 30, astUpperLimitNormal: 40 });
  assert.ok(codes(result).includes("EU_TRANSAMINASE_ABOVE_2X_ULN"));
  assert.equal(result.status, "MANUAL_REVIEW_REQUIRED");
  console.log("PASS: EU ALT above 2x ULN triggers not-recommended review, not automatic contraindication");
}
{
  const result = run({ region: "EU", alt: 35, altUpperLimitNormal: 40, ast: 30, astUpperLimitNormal: 40 });
  assert.ok(!codes(result).includes("EU_TRANSAMINASE_ABOVE_2X_ULN"));
  console.log("PASS: EU liver enzymes at or below 2x ULN do not trigger the >2x threshold");
}
{
  const result = evaluateDabigatranRules({ ...base, medicationReconciliationStatus: "NOT_PERFORMED" });
  assert.ok(codes(result).includes("MEDICATION_RECONCILIATION_NOT_PERFORMED"));
  assert.equal(result.medicationReconciliationStatus, "NOT_PERFORMED");
  console.log("PASS: medication reconciliation not performed remains incomplete");
}
{
  const result = evaluateDabigatranRules({ ...base, medications: [], medicationReconciliationStatus: "COMPLETE" });
  assert.ok(codes(result).includes("MEDICATION_RECONCILIATION_INCOMPLETE"));
  assert.equal(result.medicationReconciliationStatus, "INCOMPLETE");
  console.log("PASS: empty list cannot be marked COMPLETE without explicit empty confirmation");
}
{
  const result = evaluateDabigatranRules({ ...base, medications: ["aspirin"], medicationReconciliationStatus: "EMPTY_CONFIRMED" });
  assert.ok(codes(result).includes("MEDICATION_RECONCILIATION_INCOMPLETE"));
  console.log("PASS: EMPTY_CONFIRMED conflicts with a populated list and requires review");
}
{
  const result = run({ medications: ["aspirin"], medicationReconciliationStatus: "COMPLETE" });
  assert.equal(result.medicationReconciliationStatus, "COMPLETE");
  assert.ok(!codes(result).includes("MEDICATION_RECONCILIATION_INCOMPLETE"));
  console.log("PASS: explicit COMPLETE with parsed medicines is accepted");
}
assert.equal(DABIGATRAN_RULE_VERSION, "1.1.0-review");
console.log(`NOACare Dabigatran rule tests passed: 27 test groups. Version ${DABIGATRAN_RULE_VERSION}.`);
console.log("Reminder: software tests do not establish clinical validity.");


{
  const result = run({ region: "INDIA", indication: "NVAF", crcl: 25 });
  assert.ok(codes(result).includes("INDIA_CRCL_BELOW_30"));
  assert.equal(result.status, "BLOCK_AND_CLINICIAN_REVIEW");
  assert.equal(result.doseGenerated, false);
  console.log("PASS: India Pradaxa CrCl below 30 is blocked");
}
{
  const result = run({ region: "INDIA", indication: "NVAF", crcl: 40 });
  assert.ok(codes(result).includes("INDIA_CRCL_30_TO_50_BLEEDING_REVIEW"));
  assert.equal(result.doseGenerated, false);
  console.log("PASS: India Pradaxa moderate renal impairment requires individual bleeding review");
}
{
  const result = run({ region: "INDIA", indication: "NVAF", age: 82 });
  assert.ok(codes(result).includes("INDIA_AGE_80_PLUS_110MG_CONSIDERATION"));
  assert.equal(result.doseGenerated, false);
  console.log("PASS: India Pradaxa age 80+ label consideration is review-only");
}
{
  const result = run({ region: "INDIA", indication: "NVAF", age: 77 });
  assert.ok(codes(result).includes("INDIA_AGE_75_TO_79_INDIVIDUAL_ASSESSMENT"));
  console.log("PASS: India Pradaxa age 75-79 individual assessment");
}
{
  const result = run({ region: "INDIA", indication: "NVAF", medications: ["verapamil"] });
  assert.ok(codes(result).includes("INDIA_VERAPAMIL_110MG_CONSIDERATION"));
  assert.equal(result.doseGenerated, false);
  console.log("PASS: India Pradaxa verapamil consideration is review-only");
}
{
  const result = run({ region: "INDIA", indication: "NVAF", medications: ["systemic ketoconazole"] });
  assert.ok(codes(result).includes("INDIA_SYSTEMIC_KETOCONAZOLE_CONTRAINDICATED"));
  assert.equal(result.status, "BLOCK_AND_CLINICIAN_REVIEW");
  console.log("PASS: India Pradaxa systemic ketoconazole is blocked");
}
