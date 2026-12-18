# EMA Pradaxa VTE and oral verapamil in older adults

**Original backlog:** DOSE-EU-Dabigatran-2, scoped positive implementation. Remaining individualized combinations and operational switching remain separate.

The EMA Pradaxa SmPC Annex I section 4.2 identifies age at least 80 and concomitant verapamil as separate reasons for the same reduced 110 mg twice-daily regimen. The adult DVT/PE lower-dose recommendation is based on PK/PD analyses. Relevant tables are page 34 for the 110 mg presentation and page 74 for the 150 mg presentation. The 110 mg adult special populations section on page 36 states that verified concomitant verapamil and dabigatran should be taken at the same time. [EMA Pradaxa product information](https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf#page=34)

The candidate engine and live medication assessment now accept the age-at-least-80 overlapping pathway with independently recorded older-VTE and oral-verapamil reviews. Both confirm the reduced VTE evidence limitation. Criteria retain confirmed EU Pradaxa 110 mg hard capsules, one reconciled verified oral verapamil, CrCl above 50 mL/min, product and clinical review, adult VTE phase confirmation and absence of unresolved bleeding, medicine, or other safety findings. There is one reduction. Ages 75–79 with verapamil and CrCl of 50 or below remain held in this scope.

Focused tests cover active and extended VTE at age 80, indication and treatment phase gates, both confirmation fields, boundary ages and renal results, and active bleeding suppression. Test output is in `dabi-tests.log`. Scope remains clinician-review only. Independent whole-pathway clinical validation remains pending.
