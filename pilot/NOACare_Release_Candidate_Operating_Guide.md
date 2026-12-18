# NOACare release candidate operating guide

## Clinical reviewer workflow

Use a synthetic patient and select the jurisdiction, exact product and indication before entering measurements. Verify units, dates, renal stability, body weight, relevant laboratory reference limits, medication identity and route. Reconcile concurrent medicines before reviewing candidates. A missing or contradictory input requires resolution in the source record. Keep conditional label references separate from a complete patient-specific assessment.

Review dosing, interactions and switching separately. For switching, verify source and target products, current dose, last and next administration, local timestamp and offset, indication and target regimen. A verified timing criterion alone does not establish a complete switch. Check the source label and independent clinical expectation before recording a decision.

Verify sign-off against the saved version. Keep a correction linked to its source version and review its authorization separately. Confirm both report signature and the currently applicable authorization record before relying on an exported copy. Preserve source versions and review rationale.

## Administrator workflow

Use the existing installation and rollback instructions and current guarded synthetic test harness. Keep database apply locked until real independent approval of the installation scope and exact schema exists. Use isolated test identities, least-privilege roles and synthetic data. Keep signing keys and patient records outside release artifacts. Document the approved manifest, environment identity, permissions, test outcomes, incident response and fixture disposal before escalating to a monitored hospital pilot.

The current release candidate is for development and review. Hospital clinical use and commercial deployment require separate acceptance.
