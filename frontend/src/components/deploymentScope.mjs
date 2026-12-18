// Build-time selection, independent of the backend's authoritative enforcement.
export function parseDeploymentScope(value) {
  if (value === undefined || value === 'international') return 'international';
  if (value === 'india-only') return value;
  throw new Error('Invalid VITE_NOACARE_DEPLOYMENT_SCOPE.');
}
export const indiaOnly = parseDeploymentScope(import.meta.env?.VITE_NOACARE_DEPLOYMENT_SCOPE) === 'india-only';
export function deploymentRegionAllowed(region, restricted = indiaOnly) {
  return !restricted || region === 'India';
}
export const DEPLOYMENT_SCOPE_MESSAGE = 'This workspace accepts only Indian assessments. A foreign or unidentified saved assessment cannot be relabelled. Return to the Patient List.';
