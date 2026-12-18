# DDI scoped index reconciliation

The incoming 86 count was an aggregate. The row-level reconstruction in `ddi-reconciled.csv` starts with the 76 listed original units and reproduces the ten-unit edoxaban increment visible in the per-region aggregate. These are three U.S. NVAF named no-extra-reduction assessments, six EMA named assessments across NVAF and adult DVT/PE, and one EMA digoxin assessment. DVT and PE share the same adult treatment indication family for this count.

The reconciliation adds five U.S. Savaysa short-term active VTE modifier scopes, five EMA Xarelto verified named oral inhibitor dispositions and one new Pfizer India Eliquis clarithromycin scope. The resulting 97 entries are a scoped comparison inventory. This comparison preserves the aggregate counting convention. Additional renal or inducer warning refinements outside this index are documented separately. The index does not establish comprehensive label or medication coverage. The original 76-unit denominator and external approval restrictions retain their earlier scope.

The Pfizer India Eliquis assessment now retains the eligible base dose when confirmed oral clarithromycin is the sole reconciled medicine and the exact product is verified. Section 4.5 describes increased exposure and specifies no routine dose modification for its non-dual-strong-inhibitor group. Unconfirmed route, product or multi-medication cases continue to hold the candidate. Software tests cover the baseline, evidence attribution and negative cases. [Pfizer India Eliquis LPDELI042025, section 4.5](https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=9)

Corrected the U.S. Savaysa alert text to remove dronedarone from the list of named Hokusai VTE dose-reduction study drugs. The correction preserves clinician review for that medicine. [FDA Savaysa PI, section 14.2](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66#section-14.2)

Targeted verification with `node --test tests/ddi* src/clinicalRules/test-edoxaban-dose-candidates.mjs` passed 69 of 69. Raw output is in `ddi-tests.log`. No new original backlog row was fully closed.
