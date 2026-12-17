// Pure presentation binding shared by the form and integrated transition review.
// No new clinical criterion, schedule, regimen or authorization is introduced.
import { canonicalSwitchAgent, getAdditionalSwitchCriterion } from './switchingLabelCriteria.js';
import { supportsOralToOralPlan } from './warfarinToNoacPlanReview.js';
export function normalizeSwitchPlanRegion(region) {
  const value = String(region || '').trim().toLowerCase();
  if (['india', 'in'].includes(value)) return 'INDIA';
  if (['usa', 'us', 'united states'].includes(value)) return 'USA';
  if (['eu', 'eea', 'europe', 'european union'].includes(value)) return 'EU';
  return value ? value.toUpperCase() : '';
}
export function requiresSourceSwitchPresentation({isSwitching, region, currentAnticoagulant, target, indication} = {}) {
  if (isSwitching !== 'Yes') return false;
  const normalized = normalizeSwitchPlanRegion(region);
  const current = canonicalSwitchAgent(currentAnticoagulant);
  return supportsOralToOralPlan(normalized, current, canonicalSwitchAgent(target), indication) &&
    getAdditionalSwitchCriterion(normalized, current, target)?.verifySide === 'source';
}
export function buildSubmittedSwitchPlan({isSwitching, region, currentAnticoagulant, target, indication,
  inputs = {}, confirmed, currentDose, currentFrequency, productName, productPresentation} = {}) {
  const source = requiresSourceSwitchPresentation({isSwitching, region, currentAnticoagulant, target, indication});
  const name = typeof productName === 'string' ? productName : '';
  const presentation = typeof productPresentation === 'string' ? productPresentation : '';
  return {...inputs, confirmed, currentDose, currentFrequency,
    currentBrand: source ? name : inputs.currentBrand,
    targetBrand: source ? inputs.targetBrand : name,
    targetPresentation: source ? inputs.targetPresentation : presentation};
}
