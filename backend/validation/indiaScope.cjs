"use strict";
const { normalizeRegulatoryRegion } = require("./regulatoryRegion");
const INDIA_INDICATIONS = Object.freeze(["NVAF", "DVT", "PE", "EXTENDED_VTE"]);
const INDIA_REGION_MESSAGE = "Prescribing reference regions must agree. An established Indian assessment cannot be moved to a foreign region or vice versa; create a new assessment instead.";
// Normalize the two declaration locations, never let one silently override the other.
function resolveDraftRegion(top, data) {
  const a = normalizeRegulatoryRegion(top);
  const b = normalizeRegulatoryRegion(data.regulatoryRegion);
  if (a === false || b === false || (a && b && a !== b)) return {valid:false};
  // A blank embedded value must not overwrite the stored jurisdiction during a JSON merge.
  const cleaned = {...data};
  delete cleaned.regulatoryRegion;
  const region = a || b;
  if (region) cleaned.regulatoryRegion = region;
  if (region && [data.clinicalInfo, data.laboratoryVitals, data.medicationDetails].some(section => !sectionRegionAgrees(section, region))) return {valid:false};
  return {valid:true, data:cleaned, region};
}
function indiaRegionBoundaryAllowed(previous, next) {
  const a = normalizeRegulatoryRegion(previous), b = normalizeRegulatoryRegion(next);
  if (a === false || b === false) return false;
  return !a || !b || a === b || (a !== 'India' && b !== 'India');
}
function sectionRegionAgrees(section, top) {
  const declared = normalizeRegulatoryRegion(section?.regulatoryRegion);
  return declared !== false && (!declared || (Boolean(top) && declared === top));
}
const INDIA_SCOPE_MESSAGE = "Indian assessment scope requires NVAF, DVT, PE or EXTENDED_VTE. LVT is outside the active supported scope.";
function indiaIndicationAllowed(indication) { return INDIA_INDICATIONS.includes(indication); }
function draftScopeAllowed(data) {
  const region = normalizeRegulatoryRegion(data?.regulatoryRegion);
  if (region === "USA" || region === "EU") return true;
  return data?.clinicalInfo === undefined || indiaIndicationAllowed(data.clinicalInfo?.indication);
}
// Fixed SQL expressions only. No request value is interpolated into SQL text.
// Unknown or malformed stored regions cannot enable an expanded indication.
const IN_SCOPE_SQL = "('NVAF', 'DVT', 'PE', 'EXTENDED_VTE')";
const effectiveRegion = "COALESCE($2::text, patient_data->>'regulatoryRegion')";
const merged = "(COALESCE(patient_data, '{}'::jsonb) || $1::jsonb)";
const storedRegion = "(patient_data->>'regulatoryRegion')";
const mergedRegion = `(${merged}->>'regulatoryRegion')`;
// SQL uses exact canonical values and fails closed on malformed stored jurisdiction.
const demographicRegionStable = `(${storedRegion} IS NULL OR (${storedRegion} IN ('India','USA','EU') AND (${mergedRegion} = ${storedRegion} OR (${storedRegion} IN ('USA','EU') AND ${mergedRegion} IN ('USA','EU')))))`;
const regionStable = "($2::text IS NULL OR patient_data->>'regulatoryRegion' IS NULL OR patient_data->>'regulatoryRegion' = $2::text OR (patient_data->>'regulatoryRegion' IN ('USA','EU') AND $2::text IN ('USA','EU')))";
const stepScopeSql = Object.freeze({
  clinical: `AND ${regionStable} AND (${effectiveRegion} IN ('USA','EU') OR COALESCE(($1::jsonb->>'indication') IN ${IN_SCOPE_SQL}, false))`,
  later: `AND ${regionStable} AND (${effectiveRegion} IN ('USA','EU') OR COALESCE((patient_data->'clinicalInfo'->>'indication') IN ${IN_SCOPE_SQL}, false))`,
  demographic: `AND ${demographicRegionStable} AND ((COALESCE(patient_data, '{}'::jsonb) || $1::jsonb)->>'regulatoryRegion' IN ('USA','EU') OR NOT ((COALESCE(patient_data, '{}'::jsonb) || $1::jsonb) ? 'clinicalInfo') OR COALESCE(((COALESCE(patient_data, '{}'::jsonb) || $1::jsonb)->'clinicalInfo'->>'indication') IN ${IN_SCOPE_SQL}, false))`
});
function historicalIndiaApprovalAllowed(data) {
  return normalizeRegulatoryRegion(data?.regulatoryRegion) !== "India" || indiaIndicationAllowed(data?.clinicalInfo?.indication);
}
module.exports = { resolveDraftRegion, indiaRegionBoundaryAllowed, sectionRegionAgrees, INDIA_REGION_MESSAGE, INDIA_INDICATIONS, INDIA_SCOPE_MESSAGE, indiaIndicationAllowed, draftScopeAllowed, stepScopeSql, historicalIndiaApprovalAllowed };
