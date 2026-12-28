# NOACare India — Clinical evidence and validation gate: 16 pathways

**Review date:** 28 December 2026 (IST)  
**Audited baseline:** NOACare 1.27, `1a7a9870dac82fcc46af6b718f1263679008c30a`  
**Disposition:** DOCUMENTATION ONLY / INDEPENDENT_CLINICAL_REVIEW_PENDING  
**Clinical release authorization:** NOT_ESTABLISHED

This is an evidence and verification plan, not a prescribing protocol, an approval receipt, or an executable ruleset. It supersedes the *scope and coverage interpretation* in the earlier completion report; it does not replace historic source manifests or controlled PI evidence. No clinical logic, deployment configuration, patient records or production database changes are authorized by this document.

## 1. Scope and coverage

The 1.27 commit and its manifest establish four active Indian adult indications: NVAF, DVT, PE, EXTENDED_VTE, with four ingredients (16 combinations). LVT is excluded from new active assessments; legacy safety rejection/audit handling remains. The following is the **previous synthetic fixture** result carried forward from the supplied 1.25 verification, not a newly executed live assessment or a clinical accuracy percentage. Source review of the 1.27 ingredient engine and hybrid switching module confirms the relevant evidence gates remain present.

| Ingredient | NVAF | DVT initial | PE initial | Extended VTE |
|---|---|---|---|---|
| Apixaban | Numerical candidate | Numerical candidate | Numerical candidate | Numerical candidate |
| Rivaroxaban | Numerical candidate | Numerical candidate | Evidence conflict | Clinical conditions |
| Dabigatran | Numerical candidate | Clinical conditions | Clinical conditions | Numerical candidate |
| Edoxaban | Evidence hold | Evidence hold | Evidence hold | Evidence hold |

8/16 numerical, 3/16 conditional, 5/16 evidence restricted for that fixture. These statuses do not certify clinical effectiveness or population accuracy. A candidate is not prescribing authorization. An appropriate contraindication, unknown input, or unresolved source must produce a safe hold. It is neither necessary nor safe that every patient receives a numeric output.

## 2. Public evidence register and closure criteria

### E1. Supexa OD (edoxaban), four pathways — OPEN

- [CDSCO new drug approvals, 2025, entries 4–5](https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadApprovalNewDrugs/List%20of%20New%20Drugs%20approvemar25.pdf): tablet approval dated 20 February 2025 covers prevention of stroke/systemic embolism in adult NVAF with risk factors, treatment of DVT/PE, and recurrent VTE prevention. This is indication-level regulatory evidence, not a complete controlled posology statement.
- [Zuventus professional product page, sections 4.1–4.5](https://www.zuventus.com/products/supexa-od-15-tablets): supplies product strengths, standard/reduced-dose bands and initial parenteral treatment prerequisite, but conflicts internally on elderly dosing and P-gp inhibitor handling.
- [Zuventus hosted patient leaflet, April 2025 path, p.2](https://www.zuventus.com/sites/default/files/2025-04/Supexa%20OD%20tablet%20PIL.pdf#page=2): restricts 15 mg use to the 30 mg-to-VKA transition. The hosting date does not certify the PI revision.
- [ENGAGE AF-TIMI 48, PMID 24251359](https://pubmed.ncbi.nlm.nih.gov/24251359/) and [Hokusai-VTE, PMID 23991658](https://pubmed.ncbi.nlm.nih.gov/23991658/) provide randomized clinical support for indication-specific edoxaban therapy. Hokusai included initial heparin treatment.
- [ELDERCARE-AF, PMID 32865374](https://pubmed.ncbi.nlm.nih.gov/32865374/) examined low-dose edoxaban in very elderly Japanese NVAF patients unsuitable for approved conventional anticoagulation. It does not justify a universal age-based Indian rule.

**Closure:** obtain authenticated, current Indian product PI or equivalent controlled regulator/manufacturer clarification with revision, product and authorization linkage; reconcile age 80/15 mg, patient leaflet, P-gp/HIV interactions, renal boundary/high CrCl, hepatic exclusions and each indication/phase. Approve rule-level applicability independently. Do not promote even the seemingly non-conflicted subset from descriptive to a patient-specific dose before sign-off.

### E2. Rivaroxaban acute PE — OPEN

- [CDSCO Technical Committee 1 July 2019, p.2](https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadCommitteeFiles/46thTechnicalCommitteejuly19.pdf#page=2) summarizes the September 2014 approval as DVT treatment and prevention of recurrent DVT/PE. It does not expressly identify acute PE treatment. [2014 approval list](https://www.cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadApprovalMarketingFDC/snd2014ne.pdf) is consistent with that restricted wording.
- [Abbott Rivaxa v5.0 dated 30 May 2024, pp.1–2](https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf) has a therapeutic-indication section with recurrence-prevention wording, while the dosage section describes initial acute PE. The controlled Bayer India insert previously reviewed separately also does not expressly establish the acute PE indication. Neither a dosing paragraph nor a trial alone resolves authorization.
- [EINSTEIN-PE, PMID 22449293](https://pubmed.ncbi.nlm.nih.gov/22449293/) provides randomized clinical support in symptomatic acute PE. [2026 multidisciplinary PE guideline](https://www.jacc.org/doi/10.1016/j.jacc.2025.11.005) supports DOAC treatment in eligible PE patients. These are clinical evidence, not Indian product marketing permission.

**Closure:** obtain current product-specific Bayer and Abbott Indian PI and written reconciliation of indication/posology/strengths; or CDSCO authorization or explicit negative determination. Include acute PE severity, instability/reperfusion exclusions, initial vs continuation phase and renal/bleeding eligibility. A negative determination closes the regulatory question as not supported, not as a numerical pathway.

**Documentation discrepancy for adjudication:** the evidence registry currently refers to a 2014 “acute PE notice” in its required-evidence wording. The retrieved 2014/2019 texts instead expressly describe recurrence prevention. Correct that wording in a separately reviewed documentation/code-maintenance release; it cannot be used to clear the existing hold.

### E3. Acitrom (acenocoumarol) transitions — OPEN

- [Zuventus Supexa professional page, Table 2](https://www.zuventus.com/products/supexa-od-15-tablets) and [patient leaflet](https://www.zuventus.com/sites/default/files/2025-05/Supexa%20OD%20tablet%20PIL.pdf) provide class-based VKA transition evidence, explicitly identifying acenocoumarol as a VKA in the leaflet.
- [Indian expert recommendations, Singh et al. 2022, Table 11](https://pmc.ncbi.nlm.nih.gov/articles/PMC8933593/) supply supplementary transition guidance, not a substitute for product PI authorization.
- [Practical DOAC guide](https://pmc.ncbi.nlm.nih.gov/articles/PMC7670541/) supports accounting for pharmacodynamics, drug half-life and kidney function in transitions.

**Closure:** obtain current Acitrom PI and authenticated drug- and direction-specific confirmation or an independently approved Indian clinical transition protocol; specify current INR and its measurement time, target agent, renal function, last doses, INR measurement interference, overlap/stop criteria, indication and treatment phase. No fixed VKA-to-DOAC dose equivalence. Evaluate both directions for all four DOACs separately.

### E4. Arixtra (fondaparinux) transitions — OPEN

- [Zuventus Table 2 panel A](https://www.zuventus.com/sites/default/files/inline-images/supexa-od-table2.1-4.2.PNG) identifies fondaparinux within injectable transitions to edoxaban; [panel B](https://www.zuventus.com/sites/default/files/inline-images/supexa-od-table2.2-4.2.PNG) describes reverse parenteral-transition principles. These are useful candidate references, not a verified all-pair Indian Arixtra protocol.
- [EMA Arixtra product information](https://www.ema.europa.eu/en/documents/product-information/arixtra-epar-product-information_en.pdf) is foreign reference only; EU legal holder does not establish the Indian holder or approved local label.

**Closure:** establish current Indian product/holder and controlled PI; obtain direction-specific applicability for each DOAC with renal clearance, weight, last administration, bleeding, clinical phase and therapeutic (not prophylactic) lead-in checks. Do not assume fondaparinux and heparin rules interchangeable. Eight directed transitions require individual disposition.

### Correspondence status

Prior Indian requests remain outstanding. Current mail review found an international edoxaban information response directing the recipient to UK/EU/US information, not Indian authorization; European Bayer automatic acknowledgement does not constitute clinical evidence. A separate manufacturer response confirms a historical dabigatran brand is no longer marketed in India; historical documentation is not proof of current brand availability. No new controlling Indian documents were found. No duplicate emails sent; confidential correspondence and attachments remain outside the public repository.

## 3. Three clinical-context pathways (not evidence gaps)

| Pathway | Required inputs before selection | Negative tests |
|---|---|---|
| Dabigatran initial DVT | Confirm documented qualifying therapeutic parenteral course, timing and elapsed treatment, renal status, bleeding risk and product-specific reduction/interaction criteria | Unknown lead-in, incomplete course, prophylactic-only exposure, unknown last dose, unstable renal function |
| Dabigatran initial PE | Same plus PE stability/eligibility and no unresolved urgent-care flags | Unstable PE, reperfusion context, unknown eligibility, incomplete parenteral course |
| Rivaroxaban extended VTE | Explicit completion of required treatment interval, recurrence-risk assessment, bleeding risk, selected product/strength authority, renal function | Missing/contradictory completion or duration, absent risk, incompatible pack/strength, renal conflict |

Do not mark unknown prerequisite as completed. A selected indication or a risk score cannot by itself certify completion or appropriateness. Verify orchestrator and server gating against the ingredient-level branches, including explicit blank/null prior-treatment and duration fields. The 1.27 source contains branches that treat unknown duration or non-false completion as acceptable under some conditions; this is a static-review observation, not a demonstrated end-to-end defect. Require targeted synthetic reproduction before any clinical rule modification.

## 4. Clinical validation and release gates

The [CDSCO final Medical Device Software guidance, circular 21 July 2026, CDSCO/MD/GD/MDSW/01/2026](https://www.cdsco.gov.in/opencms/export/sites/CDSCO_WEB/Pdf-documents/Guidance-document-on-Medical-Device-Software-under-MDR-2017.pdf) describes Indian regulatory expectations, clinical/performance evidence and representative local validation. Confirm regulatory classification and applicable approval obligations with qualified regulatory personnel before clinical/commercial deployment. [IMDRF N41:2017](https://www.imdrf.org/sites/default/files/docs/imdrf/final/technical/imdrf-tech-170921-samd-n41-clinical-evaluation_1.pdf) distinguishes scientific association, analytical validation, and clinical validation.

1. Intake: record document title, country, product, strengths, issuer, revision, date acquired, source, SHA-256 of controlled bytes, exact section/page, limitations, reviewer, and scope. Keep public URLs distinct from controlled documents.
2. Independent review: cardiologist/haematologist and clinical pharmacist adjudicate each drug/indication/phase/brand and switching direction, including disagreements, contraindications and DDI severity; a qualified regulatory reviewer separately confirms Indian scope. Approve source-to-rule traceability. No simulated signatures, no retrospective blanket approvals.
3. Isolated verification: independently prepared expected results; all 16 combinations with initial, continuation, extended and inappropriate phases; age thresholds 75/80, weight 60, unrounded CG CrCl near relevant drug-specific 15/30/50/95 thresholds, active or unknown bleeding, hepatic impairment, renal replacement, multiple interacting drugs, unknown med identity, missing or discrepant lab data, interrupted treatment, high-risk PE and switching directions. Preserve all other gates. Test exact boundary values and their adjacent values, incorrect unit conversion, reconciliation and tampered server payload.
4. Independently adjudicated representative Indian clinical cases and clinician workflow evaluation: protocol, ethics/privacy and appropriate regulatory approvals, prespecified accuracy/coverage and harm metrics, confidence intervals, separate development and validation sets, subgroup performance and error adjudication. No production patient writes for testing. Record justified abstentions separately from unsafe failures and from correctly selected numerical candidates. Test live-equivalent authenticated workflows only in an independently confirmed isolated environment.
5. Release: require no unresolved critical harm findings, approved risk acceptance and clinical/regulatory sign-off; source-manifest integrity, FE/BE regression, lint/build, security and deployment verification; controlled rollout and monitoring. Keep `clinicalReleaseAuthorization: NOT_ESTABLISHED` until authorized. An observed zero-error test suite does not demonstrate zero future clinical errors.

## 5. Result of this review

- Four retained evidence gaps: 0 formally closed / 4 open. Relevant scientific and regulatory evidence is strengthened, but not sufficient for executable rule activation.
- Previous synthetic numerical coverage: 8/16; conditional 3/16; evidence-restricted 5/16. If all three clinical context prerequisites are met, those rows may be eligible for numerical results; do not presume 11/16 without a fresh validated fixture. If a product-indication is not authorized, the correct result stays non-numerical.
- No new regression suite was run during this documentary review. GitHub source read and source-linked evidence review only. Clinical performance, live authenticated assessment and independent clinical approval are not verified here.
- Active clinical rules, historical manifests and production database must remain unchanged.
