NOACare — Edoxaban Direct-Engine Safety Gate Patch
Date: 2026-12-03

Files:
- src/clinicalRules/edoxabanRules.js
- src/clinicalRules/test-edoxaban-direct-safety-regression.mjs

Scope:
- Adds direct-engine explicit Yes/No parsing for safety fields.
- Missing, blank, null, and unrecognised safety values create REVIEW flags.
- Positive active bleeding, pregnancy, breastfeeding, hepatic coagulopathy, and severe hypersensitivity create BLOCK flags.
- Positive mechanical valve, moderate/severe rheumatic mitral stenosis, and triple-positive APS create REVIEW flags.
- Preserves the existing regional dose-reference logic and doseRecommendation: null.

Important source limitation:
The uploaded 49-page Reddy-Edoxaban Product Monograph is a Health Canada monograph (initial authorisation March 5, 2024; preparation May 13, 2025), not proof of Indian marketing authorisation or an India-approved PI. The uploaded CDSCO SEC recommendation dated 05-Jun-2024 concerns Zuventus Healthcare Ltd. and does not prove final marketing permission or a Dr. Reddy's Indian label. The uploaded EU RMP is a risk-management-plan summary and explicitly points to the SmPC for full product information. The existing INDIA source status therefore remains NOT_VERIFIED and must not be changed based on these files alone.

No regional dose rules, interaction catalogue, database contracts, or adapter behavior are changed.
This is a software safety-gate patch, not clinical validation or regulatory approval.
