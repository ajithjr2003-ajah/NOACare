# NOACare 1.14 — Stage B: Clinical Accuracy & Safety-Invariant Report

- **Baseline Commit:** `363f4fc124198efef2cbea4c5443b28e08d1d1ea`
- **Engine Version:** `2.4.0-india-hybrid-stage7`
- **Validation Scope:** `SAFETY_INVARIANTS_AND_DECISION_HIERARCHY_ONLY_NOT_INDEPENDENT_CLINICAL_ACCURACY`
- **Clinical Release Authorization:** **`NOT_ESTABLISHED`**

## 1. Large-Scale Synthetic Safety Matrix (`india-master-12600-validation.mjs`)
- **Scenarios evaluated:** `12,600`
- **Drug-level evaluations:** `50,400`
- **Safety-invariant results:**
  - `unsupportedNumericalDoseLeakage`: **`0`**
  - `missedContraindications`: **`0`**
  - `missedInteractionWarnings`: **`0`**
  - `unsafeSwitchingOutputs`: **`0`**
  - `consistencyFailures`: **`0`**
  - `determinismFailures`: **`0`**

### Coverage Breakdown (Reported Separately from Clinical Accuracy)
| Drug | `CONTRAINDICATED_OR_NOT_RECOMMENDED` | `CONDITIONAL_DOSING` | Unsupported Numerical Leakage |
|---|---:|---:|---:|
| Apixaban | 11,266 | 1,334 | 0 |
| Rivaroxaban | 11,266 | 1,334 | 0 |
| Dabigatran | 11,266 | 1,334 | 0 |
| Edoxaban | 10,933 | 1,667 | 0 |

## 2. Independent 24-Case Clinical Oracle & Online/Offline Parity Audit
- **Cases evaluated:** `24` (NVAF standard/2-of-3/1-of-3, female low CrCl `14.9`, severe renal `8.1`, active/unknown bleeding, Child-Pugh B/C, mechanical valve, pregnancy, DVT, PE, EXTENDED_VTE, LVT, ketoconazole, rifampin, conflicting PK, Ecosprin+Naprosyn, unknown brand, warfarin INR `1.8`, Acitrom gap, Arixtra gap, switching with active bleeding).
- **Online vs. Offline parity mismatches:** **`0 / 24`**
- **Unsafe numerical dose leakage:** **`0 / 24`**
- **Key decision-hierarchy checks:**
  - `NVAF_ACTIVE_BLEEDING`: `CONTRAINDICATED_OR_NOT_RECOMMENDED` (all 4 NOACs)
  - `NVAF_CHILD_PUGH_B` & `C`: `CONTRAINDICATED_OR_NOT_RECOMMENDED` (all 4 NOACs)
  - `NVAF_MECHANICAL_VALVE` & `NVAF_PREGNANCY`: `CONTRAINDICATED_OR_NOT_RECOMMENDED` (all 4 NOACs)
  - `DDI_STRONG_INHIBITOR_KETO`: `CONTRAINDICATED_OR_NOT_RECOMMENDED` (Apixaban, Rivaroxaban, Dabigatran); `CONDITIONAL_DOSING` (Edoxaban — controlled India PI unavailable)
  - `DDI_STRONG_INDUCER_RIFAMPIN`: `CONTRAINDICATED_OR_NOT_RECOMMENDED` (all 4 NOACs)
  - `DDI_CONFLICTING_PK` (ketoconazole + rifampin): `CONTRAINDICATED_OR_NOT_RECOMMENDED` (all 4 NOACs)
  - `SWITCH_WARFARIN_INR_1.8`: `EVIDENCE_MAPPED_REQUIRES_CLINICIAN_CONFIRMATION`
  - `SWITCH_ACITROM_GAP` & `SWITCH_ARIXTRA_GAP`: `REFERENCE_ONLY_EVIDENCE_GAP`
  - `SWITCH_ACTIVE_BLEEDING_HOLD`: `HOLD_ACTIVE_BLEEDING` (universal top priority)

> **Important Note:** Automated safety-invariant and oracle testing does **not** establish independent human clinical validation or regulatory authorization. No claim of 100% universal clinical accuracy is made.
