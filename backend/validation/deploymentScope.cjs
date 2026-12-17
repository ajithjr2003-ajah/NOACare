'use strict';
// A deployment restriction, not a clinical rule or a release authorization.
function parseDeploymentScope(value) {
  if (value === undefined || value === 'international') return 'international';
  if (value === 'india-only') return value;
  throw Error('Invalid NOACARE_DEPLOYMENT_SCOPE; use india-only or international.');
}
const mode = parseDeploymentScope(process.env.NOACARE_DEPLOYMENT_SCOPE);
const indiaOnly = mode === 'india-only';
const deploymentRegionAllowed = region => !indiaOnly || region === 'India';
const deploymentStoredSql = indiaOnly ? "AND patient_data->>'regulatoryRegion' = 'India'" : '';
const DEPLOYMENT_SCOPE_MESSAGE = 'This deployment accepts only explicitly identified Indian assessments. Foreign or unidentified saved assessments must not be relabelled.';
module.exports = {parseDeploymentScope, indiaOnly, deploymentRegionAllowed, deploymentStoredSql, DEPLOYMENT_SCOPE_MESSAGE};
