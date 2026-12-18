# DDI verification

| Backlog scope | Finding | Resolution and verification |
| --- | --- | --- |
| DDI-005 reconciliation safety gate | An identified ingredient could repeat under a recognized synonym inside one combination record while the checker only caught duplicates across separate records. | The checker now detects repeated canonical ingredients within and across records. Screening remains incomplete, known interaction alerts are retained, and integrated tests verify the dose hold. |
| DDI-005 reconciliation safety gate | A non-list ingredient payload or explicit unresolved status with an empty ingredient list could be treated as a manual medicine and fall back to a label-screened display name. | The checker requires verification of declared structured ingredient details and suppresses the dose candidate when malformed metadata is present. Legacy manual records with an empty list and blank resolution status still use the existing manual pathway. |

The normalization changes are software safety controls. The [AHRQ medication reconciliation primer](https://psnet.ahrq.gov/primer/medication-reconciliation) supplies context for identifying and resolving discrepancies. Product-specific label criteria and dose adjustments are unchanged in this batch.

The 17-row audit and 76-unit denominator remain limited to the original audited DDI scopes. No additional whole-row closure or general coverage percentage is claimed. DDI-006 remains blocked by exact Indian product confirmation and DDI-007 remains blocked by conflicting source provisions, as recorded in the existing audit.

Targeted command in `frontend/` is `node --test tests/ddi*`. Output is in `ddi-tests.log`. The scan covers route and ingredient uncertainty, duplicate ingredients, renal boundaries, product attribution, and protection against conflicting adjustments within the existing scoped rules.
