# Scoped switching worklist execution

Run from the package root with `node pilot/qa/sprint/switch-worklist.mjs`. The harness reads the 60 complete-scope reviewer worklist rows in `pilot/qa/delta/worklist.csv` and writes `switch-worklist-results.csv`. Cases use synthetic, label-derived regimens and independently selected timing or INR boundaries. The production dose, interaction, source profile, switching, integrated and displayed-candidate gate functions are invoked in process.

All 84 indication-specific executions passed across 46 directions. The 84 executions cover 36 NVAF, 24 DVT and 24 PE cases. Each execution verifies a positive case, an out-of-bound timing or INR, a mismatched submitted regimen and incomplete medication reconciliation. Eighteen also verify suppression after a four-day parenteral lead-in, for 354 total positive and negative assessments.

The harness records separately the raw dose evaluation, integrated assessment, DDI status, clinician approval requirement and displayed-candidate status. Positive matches retain clinician authorization. The results are software observations on this fixture set. Independent clinical review, any unsupported indications, partial and unresolved directions, and live workflow verification remain separate.
