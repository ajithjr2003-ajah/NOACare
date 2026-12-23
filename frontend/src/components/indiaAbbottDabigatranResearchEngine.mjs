/** Explicit research-only entry point; no prescribing approval or dose output. */
import { evaluateAllIndiaHybridNoacs } from './indiaHybridAdaptiveEngine.mjs';
import { compareAuditedIndiaAbbottDabigatran } from './indiaAbbottDabigatranAuditedComparison.mjs';

export function evaluateIndiaAbbottDabigatranResearch(input = {}, options = {}) {
  return compareAuditedIndiaAbbottDabigatran(input, evaluateAllIndiaHybridNoacs(input), options);
}
