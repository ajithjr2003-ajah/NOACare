# Scoped switching verification

FDA Eliquis §2.5 covers one parenteral bridge approach when switching apixaban to warfarin. It describes initiation at the omitted next apixaban dose and cessation once INR enters an acceptable range. Initial INR results can reflect apixaban. The application compares chronology and a documented measured INR against the clinician-authored INR range only after clinicians confirm sample reliability and continued warfarin and INR monitoring. There is no default acceptable range. This remains a partial clinician-submitted criterion with independent approval pending.

- Backlog direction: SW-USA-Apixaban-Warfarin
- Source and test: frontend/src/components/warfarinTransitionReview.js and warfarinTransitionReview.test.mjs. Website fields are in MedicationDetails.jsx.
- Primary label: [FDA Eliquis prescribing information §2.5, June 2026, PDF page 6](https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220073s001lbl.pdf#page=6).
- Focused software results: 121/121 passing in switch-targeted.log.
- Worklist: 84/84 indication-specific executions across 60 reviewed scopes and 46 directions using the actual clinical functions. inputs.json exports the exact synthetic inputs for every positive and applicable negative execution. See switch-worklist.log and ../sprint/switch-worklist-results.csv for observed outputs.
- Reconciliation: 46 complete in at least one scope, 30 partial, 45 unresolved and 47 unsupported. No direction was promoted and no regimen or treatment order is issued.
