# Switching verification

The runtime exporter and original 208-row backlog reconcile to 168 unique regional direction IDs. The companion direction audit preserves the original direction scope, current assessment disposition, mapped source, test and exact remaining dependency. It reports 46 directions with a complete submitted-plan review in at least one listed indication, 30 partial criteria, 45 evidence-blocked directions and 47 unsupported in the implementation. No switching row was newly promoted or fully closed in this run.

| Backlog IDs | Verified scope and remaining requirement |
| --- | --- |
| SW-USA-Edoxaban-Warfarin and SW-EU-Edoxaban-Warfarin | FDA Savaysa §2.4 and EMA Lixiana §4.2 Table 2 anchor the previously implemented parenteral initiation and clinician-confirmed stable INR cessation criteria. The clinician must verify the target and bridge regimens, follow-up and clinical safety. |
| SW-EU-Dabigatran-UFH and SW-EU-Dabigatran-LMWH | EMA Pradaxa §§4.2 and 4.3 supply the adult NVAF/DVT/PE 12-hour interval and severe renal impairment restriction. The clinician must separately authorize the parenteral target regimen and interpret clinical eligibility. |
| All 76 directions carrying a complete scoped review or partial criterion | Reference clock parsing now rejects nonexistent and repeated local times, invalid calendar dates, and implicit coercion. Explicit offsets and validated timestamps are supported. Existing event chronology, clinician review and treatment restrictions remain active. |
| SW-USA-Fondaparinux-Apixaban and SW-USA-Fondaparinux-Rivaroxaban | FDA Eliquis §2.5 and Xarelto §2.3 describe scheduled other-anticoagulant transitions. To activate the exact Arixtra pathway, verify authenticated source treatment product, renal function, last and next dose, target VTE phase and full clinical workflow. No classification change. |

The FDA Eliquis and Xarelto prescribing information is linked in the existing direction inventory. FDA Arixtra prescribing information §§2.4 and 4 identifies indication-specific treatment strengths and the severe renal impairment contraindication. The runtime audit is a software reconciliation, and clinical approval remains pending.

- [FDA Eliquis prescribing information](https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220073s001lbl.pdf#page=6)
- [FDA Xarelto prescribing information](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610)
- [FDA Arixtra prescribing information](https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/021345s052lbl.pdf)
- [FDA Savaysa prescribing information](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66)
- [EMA Lixiana product information](https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=5)
- [EMA Pradaxa product information](https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf#page=75)

See switch-targeted-tests.log for observed results and switch-matrix-reconciliation.log for the runtime reconciliation.
