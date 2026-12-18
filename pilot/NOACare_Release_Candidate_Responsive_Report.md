# Responsive clinical interface verification

| Synthetic Chromium fixture | Widths tested (px) | Verified behavior |
| --- | --- | --- |
| Patient and laboratory | 320, 390, 768, 1024, 1440 | Full-precision CrCl input; missing-sex handling; no horizontal overflow or script exceptions |
| VTE assessment | 390, 1440 | Active and extended treatment form payloads |
| Medication and transitions | 390, 768, 1024, 1440 | Indian oral medication candidate; EU LMWH schedule confirmation and reset; U.S. apixaban and EU edoxaban interaction attestation; EU apixaban-to-warfarin INR criterion, evidence link and block after an INR change |

Flows were exercised as synthetic screen fixtures in the existing frontend. Hospital test coverage still requires authenticated sequential navigation, database persistence, supported native devices and additional browser engines. Raw Chromium output and reproducible fixtures are included.
