# NOACare Phase 9D — Uploaded evidence inventory

Prepared from the four user-supplied ZIP archives received in this conversation. ZIP integrity checks passed. This inventory records document identity and intended use; it is not an independent regulatory-authentication certificate.

## Selected product information archive

`final selected  PI s.zip`

| File | Document identity observed | NOACare use / limitation |
|---|---|---|
| `eliquis latest india.PDF` | Pfizer Limited India Eliquis PI, April 2025; Licensed user: Pfizer Limited, India | India apixaban reference profile |
| `eliquis latest fda.pdf` | US FDA Eliquis prescribing information; Reference ID 5822317 | USA apixaban profile |
| `eliquis latest eu.pdf` | EMA Eliquis SmPC | EU apixaban profile |
| `pradaxa latest india.pdf` | Pradaxa product information; 75/110/150 mg capsules; regional provenance must be retained with the exact PI metadata | India dabigatran reference; reconcile against brand-specific current insert |
| `torrent pharma india.pdf` | AFOGATRAN (dabigatran etexilate) Indian professional product monograph | India dabigatran supporting product monograph; keep distinct from Pradaxa PI |
| `dafinim MSN pharma  india.pdf` | Dabigatran product information from MSN Pharma; exact current marketing authorization should be confirmed | India supporting product information; not interchangeable with another manufacturer's PI without explicit profile selection |
| `pradaxa latest us.pdf` | US FDA Pradaxa prescribing information; Reference ID 5647188 | USA dabigatran profile |
| `pradaxa latest eu.pdf` | EU Pradaxa SmPC | EU dabigatran profile; multi-presentation content requires strength/formulation-specific parsing |
| `xarelto latest india.pdf` | The PDF's own first page identifies US XARELTO prescribing information; text includes US FDA labeling/Reference ID 4299056 | Do NOT treat as an Indian PI. Retain as US-label source only unless a separate Indian PI is supplied |
| `xarelto latest us.pdf` | US FDA Xarelto prescribing information | USA rivaroxaban profile |
| `xarelto latest eu.pdf` | EU Xarelto SmPC | EU rivaroxaban profile; distinguish 2.5 mg vascular, 10 mg prophylaxis/extended and 15/20 mg NVAF/VTE pathways |
| `lixiana latest eu.pdf` | EU Lixiana SmPC | EU edoxaban profile |
| `savayasa latest us.pdf` | US FDA SAVAYSA prescribing information | USA edoxaban profile; preserve US NVAF CrCl >95 mL/min restriction |
| `edoxaban india supportive journal.pdf` | Indian expert consensus/review article, not a product PI | Supporting evidence only; not an Indian product label |
| `Edoxaban60mgBEstudy.pdf` | Journal/research document | Supporting evidence only; not a substitute for Indian approved product information |
| `NAMS task force VTE india.pdf` | Indian expert task-force report on VTE | Clinical context; not a product PI |
| `2024 ESC AF guideline...pdf` | 2024 ESC AF guideline | EU clinical guideline context; not a substitute for each drug's SmPC |

## DDI archive

`DDI.zip`

Priority references identified:
- 2021 EHRA Practical Guide on NOAC use — comprehensive practical DDI and clinical management reference; confirm each interaction against the selected regional PI.
- JACC review: *Select Drug-Drug Interactions With Direct Oral Anticoagulants* — supporting mechanism and clinical interaction reference.
- `appendix1-directoral-anticoagulant DDI.pdf` — concise interaction table; supporting quick reference.
- `DOAC Cheat Sheet.pdf` — secondary quick reference only.
- Indian consensus paper — regional practice context, not a complete medicine-level interaction database.

The other included Indian Heart Journal papers are mostly case reports/editorials and are not a comprehensive DDI catalogue. They should not be treated as drug-interaction rules merely because they are in the archive.

## Anticoagulant switching archive

`AC SWITCH PROTOCOL.zip`

- `AC SWITCHING USFDA.pdf` — US transition information / clinical review.
- `ANTICOAGULANT SWITCING EUROPE.pdf` — EHRA 2021 practical guide content.
- `converting-between-anticoagulants.pdf` — practical conversion guide; local policy and source date must be recorded.
- `Switching-To-From-Anticoagulants.pdf` — conversion table; supporting source, not sufficient by itself to automate every patient pathway.

The code must use a directional matrix (A→B is not assumed equivalent to B→A), indication/renal-function checks where relevant, and explicit manual review when source instructions are absent or conflicting.

## Clinical guidelines archive

`clinical guidelines.zip`

Key files include:
- US: AHA/ACC AF guideline; CHEST VTE guideline; ASH DVT/PE guideline; AHA/ACC PE guideline; AHA LV thrombus scientific statement.
- EU: ESC AF guideline; ESC PE guideline; ESVS venous thrombosis guideline; EHRA practical guide.
- India: ICMR AF guidance; NAMS VTE task-force report; Indian Society of Gastroenterology position statement.
- Other: 2025 practical DOAC guidance and reversal reference.

These guidelines support indication selection, patient assessment and clinical context. Product-specific dose and interaction rules should still be linked to the selected product information.

## Implementation rules

1. Preserve the source filename, document title, publisher/manufacturer, jurisdiction, revision/date, section/page and verification status for every executable rule.
2. Never infer a region from a filename alone. Verify the document's own title page and content.
3. Keep India, USA and EU rules separate. Do not silently substitute a US or EU product label for an Indian product label.
4. LVT must remain specialist/manual review unless a selected source explicitly supports the drug and regimen; do not copy NVAF/VTE dose schedules to LVT.
5. No rule should produce a patient-specific dose if required data are missing, contradictory, outside the source's scope, or trigger a non-informational safety flag.
6. DDI screening is a curated screen, not a complete database. Unknown or unresolved ingredients must produce an explicit review alert.
7. Switching instructions must be source-backed, directional, region-specific and indication-aware. Never infer a transition interval from a generic rule.
8. Software regression tests do not constitute clinical validation. Independent pharmacist/physician review and a documented clinical validation protocol remain release gates.
