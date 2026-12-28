# NOACare 1.28 — Release-blocking safety findings and isolated candidate remediation

Date: 2026-12-28 IST. Baseline GitHub main: `01eafed9578379fbd09f84f3c97b2a98b9d56c0d` (application 1.27). Status: **REVIEW_ONLY — DO NOT APPLY TO PRODUCTION**. Clinical release authorization remains NOT_ESTABLISHED. No active production source, database, credentials, configuration or clinical rules modified by this document.

## Reproduced findings

A direct Git clone was unavailable due to SSL certificate-chain failure in the execution environment. No insecure TLS override was used. The GitHub connector retrieved 39 dependency files at the pinned commit; the original blobs of the four candidate-edited files were checked against their Git SHA-1s. An isolated Node v24.24.0 harness exercised the real ingredient evaluator and higher-level India hybrid orchestrator. No database, browser patient data, or live writes were involved.

- **Release blocker A (extended VTE):** a complete synthetic clinical input with unknown or missing prior treatment completion and duration and a standard recurrence risk returned confirmed numerical candidates for apixaban, rivaroxaban and dabigatran from the orchestrator; the consistency check still passed. Explicit negative completion held apixaban and rivaroxaban but did not hold dabigatran. This is a reproduced software safety defect, not an evidence gap. Documented previous therapy is distinct from a fixed duration; do not impose an invented six-month threshold on dabigatran.
- **Release blocker B (input binding):** changing prior treatment completion/duration produced the same hybrid input digest even when its dose disposition changed.
- **Workflow defect C:** `ClinicalInfo.jsx` main assessment options do not include standalone `EXTENDED_VTE` even though backend scope accepts it. Extended-specific fields render only in DVT/PE. The submit handler clears standalone prior completion to Unknown; India recurrence-risk selection uses NOT_HIGH while hybrid expects STANDARD/LOW/HIGH. The offline scope-selector change did not verify this separate main workflow.
- **Workflow defect D:** the adaptive questionnaire does not explicitly collect both prior completion and duration for extended pathways.

## Verified supporting evidence

- [Pfizer India Eliquis prescribing summary](https://www.pfizerpro.in/medicine/eliquis/support-and-services/summary-of-prescribing-information) establishes completion of six months of prior treatment for the extended-dose regimen.
- [Abbott Rivaxa India PI v5, p.2](https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf#page=2) specifies completion of at least six months for extended recurrence prevention, with individualized recurrence-risk selection. This does not clear the acute PE conflict.
- [Abbott Dablexa PI v4, p.2](https://www.abbottsmartpack.in/wp-content/uploads/2024/02/Dablexa_PI_v4_200224.pdf#page=2) distinguishes initial treatment after parenteral anticoagulation from recurrence prevention after previous treatment. It is not a replacement for the Pradaxa controlled PI; obtain independent applicability review.
- No new controlling India manufacturer reply was found. All four evidence holds remain preserved. [Zuventus page](https://www.zuventus.com/products/supexa-od-15-tablets) and [leaflet p.2](https://www.zuventus.com/sites/default/files/2025-04/Supexa%20OD%20tablet%20PIL.pdf#page=2) continue to conflict on elderly/15 mg instructions. [CDSCO 2019 record](https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadCommitteeFiles/46thTechnicalCommitteejuly19.pdf#page=2) does not expressly establish acute PE treatment authority.

## Isolated candidate, not released

Four files proposed: ingredient evaluator (fail closed on missing verified extended prerequisites, no dose table additions), hybrid orchestrator (bind completion/duration in digest), adaptive questionnaire (explicit requested facts), ClinicalInfo (India-only standalone selector, extended input fields and canonical risk options; clear stale phase facts when switching indication). No new dose, frequency or switching regimen enabled; no blocked evidence pathway unlocked.

| Same 25 synthetic regression tests | Baseline | Isolated candidate |
|---|---:|---:|
| Passed | 13 | 25 |
| Failed | 12 | 0 |

The 25 tests cover three indication codes for extended context and unknown/negative/short/blank treatment history, documented completion positive control, digest differences, missing-question generation, dabigatran lead-in boundary, acute PE and edoxaban holds, active bleeding. The short-duration test deliberately checks six-month applicability only for apixaban and rivaroxaban; dabigatran requires its own locally adjudicated treatment-phase applicability. Old NOT_HIGH values are not silently upgraded to STANDARD. React UI components were source-reviewed only; no Vite/ESLint/full FE or backend suite or authenticated workflow executed. This candidate may require additional changes for older persisted values, server-side validation, offline binding, race protection, manifest chain, and clinical adjudication. It is not a verified application release. Suspend clinical reliance on affected extended-VTE recommendations until independently reviewed and corrected.

## Reviewer checklist

1. Reproduce baseline failure and review exact current controlled Indian PI and intended use; obtain cardiology/clinical pharmacy approval, regulatory review as appropriate.
2. Apply patch only in clean isolated checkout (not directly to main); use `git apply --check` first. Run supplied harness from repository root as a temporary `phase-safety.test.mjs`. In candidate this check passed using verified LF source files.
3. Check UI rendered workflow and state persistence including standalone Extended VTE, legacy saved values, input edits/recomputation, shared FE/BE schema, server revalidation and offline workflow. Ensure unknown or stale inputs cannot be marked confirmed. Review risk codes and clinical questionnaire bindings. Do not infer completion from merely selecting extended prevention.
4. Extend test suite to independently adjudicated 16 combinations plus phase/renal/hepatic/DDI/switching boundaries, negative tests, mutation and tamper tests. Rerun complete frontend/backend suites, safety matrix, lint/build, manifest verification; isolate all database testing. No production writes.
5. Release only on independent approval and complete verification. Update manifests and release records under existing process. If clinical authority denies a product/indication, retain the hold.

## Proposed unified diff (review-only)

```diff
--- a/frontend/src/clinicalRules/indiaIngredientEngines.mjs
+++ b/frontend/src/clinicalRules/indiaIngredientEngines.mjs
@@ -333,7 +333,7 @@
   const priorDone = explicitBool(clinicalInfo.priorVteTreatmentCompleted);
   const months = num(clinicalInfo.completedTreatmentMonths);
   if (rawPhase === 'EXTENDED' || priorDone === true) {
-    if (priorDone === false || (months !== null && months < 6)) {
+    if (priorDone !== true || months === null || months < 6) {
       return 'EXTENDED_PREREQUISITE_UNMET';
     }
     if (months !== null && months >= 6) return 'EXTENDED';
@@ -470,7 +470,7 @@
     const months = num(ctx.clinicalInfo?.completedTreatmentMonths);
     const extPrereqUnmet =
       resolvedPhase === 'EXTENDED_PREREQUISITE_UNMET' ||
-      (ctx.indication === 'EXTENDED_VTE' && (priorDone === false || (months !== null && months < 6)));
+      (ctx.indication === 'EXTENDED_VTE' && (priorDone !== true || months === null || months < 6));
     const phase = ctx.indication === 'EXTENDED_VTE'
       ? (extPrereqUnmet ? 'EXTENDED_PREREQUISITE_UNMET' : 'EXTENDED')
       : resolvedPhase;
@@ -693,7 +693,7 @@
     const completedMonths = num(ctx.clinicalInfo?.completedTreatmentMonths);
     const extPrereqUnmet =
       resolvedPhase === 'EXTENDED_PREREQUISITE_UNMET' ||
-      (ctx.indication === 'EXTENDED_VTE' && (priorDone === false || (completedMonths !== null && completedMonths < 6)));
+      (ctx.indication === 'EXTENDED_VTE' && (priorDone !== true || completedMonths === null || completedMonths < 6));
     const phase = ctx.indication === 'EXTENDED_VTE'
       ? (extPrereqUnmet ? 'EXTENDED_PREREQUISITE_UNMET' : 'EXTENDED')
       : resolvedPhase;
@@ -703,8 +703,8 @@
         phase === 'EXTENDED' &&
         crcl !== null &&
         crcl >= 50 &&
-        (ctx.indication === 'EXTENDED_VTE' ? priorDone !== false : priorDone === true) &&
-        (completedMonths === null || completedMonths >= 6) &&
+        priorDone === true &&
+        completedMonths !== null && completedMonths >= 6 &&
         ['LOW', 'STANDARD', 'HIGH'].includes(extRisk)
       ) {
         const isHigh = extRisk === 'HIGH';
@@ -734,6 +734,7 @@
         doseAdjustmentCriteria: ['Standard extended prevention: 10 mg OD; high recurrence risk: 20 mg OD.'],
         missingInformation: [
           ...(crcl === null || crcl < 50 ? ['CrCl >=50 mL/min confirmation (CrCl 15-49 requires PK risk adjudication)'] : []),
+          ...(priorDone !== true || completedMonths === null || completedMonths < 6 ? ['Confirmation of completed prior VTE treatment and at least 6 months of therapy'] : []),
           ...(!['LOW', 'STANDARD', 'HIGH'].includes(extRisk) ? ['Individualized VTE recurrence risk level (STANDARD/LOW -> 10 mg OD vs HIGH -> 20 mg OD)'] : []),
         ],
         conditionalRegimens: [
@@ -933,6 +934,9 @@
 
   const isAcuteVte = ['DVT', 'PE'].includes(ctx.indication);
   const leadDays = num(ctx.clinicalInfo?.initialParenteralDays);
+  if ((ctx.indication === 'EXTENDED_VTE' || (isAcuteVte && upper(ctx.clinicalInfo?.treatmentPhase) === 'EXTENDED')) && explicitBool(ctx.clinicalInfo?.priorVteTreatmentCompleted) !== true) {
+    missing.push('Explicit confirmation of prior VTE treatment completion for recurrence prevention');
+  }
   if (isAcuteVte && (leadDays === null || leadDays < 5)) {
     missing.push('Completion of >=5 days initial parenteral anticoagulation (Pradaxa India VTE requirement)');
   }
--- a/frontend/src/components/ClinicalInfo.jsx
+++ b/frontend/src/components/ClinicalInfo.jsx
@@ -381,7 +381,7 @@
   };
 
   const updateIndication = (value) => {
-    setForm(prev => isIndiaRegion(regulatoryRegion) ? {...lvtEdit(prev, 'indication', value), indiaPePresentationConfirmed:'Unknown'} : ({ ...prev, indication: value }));
+    setForm(prev => isIndiaRegion(regulatoryRegion) ? {...lvtEdit(prev, 'indication', value), indiaPePresentationConfirmed:'Unknown', ...(prev.indication !== value ? {treatmentPhase:'', apixabanTreatmentDay:'', rivaroxabanTreatmentDay:'', initialParenteralDays:'', priorVteTreatmentCompleted:'Unknown', completedTreatmentMonths:'', extendedVteRecurrenceRisk:''} : {})} : ({ ...prev, indication: value }));
 
     setError('');
   };
@@ -793,6 +793,7 @@
   // ===================================================
 
   const handleNext = () => {
+    const isExtendedVte = isIndiaRegion(regulatoryRegion) && form.indication === 'EXTENDED_VTE';
 
     if (!indiaIndicationAllowed(regulatoryRegion, form.indication)) {
       setError(INDIA_SCOPE_MESSAGE);
@@ -878,10 +879,11 @@
       apixabanTreatmentDay: form.treatmentPhase === 'TREATMENT' ? form.apixabanTreatmentDay : '',
       rivaroxabanTreatmentDay: form.treatmentPhase === 'TREATMENT' ? form.rivaroxabanTreatmentDay : '',
       initialParenteralDays: ['DVT', 'PE'].includes(form.indication) ? form.initialParenteralDays : '',
-      priorVteTreatmentCompleted: ['DVT', 'PE'].includes(form.indication) && form.treatmentPhase === 'EXTENDED'
+      treatmentPhase: isExtendedVte ? 'EXTENDED' : form.treatmentPhase,
+      priorVteTreatmentCompleted: (isExtendedVte || (['DVT', 'PE'].includes(form.indication) && form.treatmentPhase === 'EXTENDED'))
         ? form.priorVteTreatmentCompleted : 'Unknown',
-      completedTreatmentMonths: form.treatmentPhase === 'EXTENDED' ? form.completedTreatmentMonths : '',
-      extendedVteRecurrenceRisk: form.treatmentPhase === 'EXTENDED' ? form.extendedVteRecurrenceRisk : '',
+      completedTreatmentMonths: isExtendedVte || form.treatmentPhase === 'EXTENDED' ? form.completedTreatmentMonths : '',
+      extendedVteRecurrenceRisk: isExtendedVte || form.treatmentPhase === 'EXTENDED' ? form.extendedVteRecurrenceRisk : '',
       assessmentInputs: {
         age,
         sex,
@@ -1017,6 +1019,7 @@
             <div className="ci-indication-grid">
 
               {filterIndiaIndications(regulatoryRegion, [...indicationOptions,
+                ...(isIndiaRegion(regulatoryRegion) ? [{ value: 'EXTENDED_VTE', title: 'Extended VTE', subtitle: 'Prevention of recurrent DVT or PE', icon: '↻' }] : []),
                 ...(['USA', 'EU'].includes(String(regulatoryRegion).trim().toUpperCase()) ? [
                   { value: 'CAD', title: 'Coronary artery disease', subtitle: 'Xarelto vascular prevention', icon: '+' },
                   { value: 'PAD', title: 'Peripheral artery disease', subtitle: 'Xarelto vascular prevention', icon: '+' }
@@ -1393,7 +1396,7 @@
                           onChange={update}
                           options={[
                             { value: '', label: 'Not assessed' },
-                            { value: 'NOT_HIGH', label: 'Confirmed not high' },
+                            { value: isIndiaRegion(regulatoryRegion) ? 'STANDARD' : 'NOT_HIGH', label: 'Confirmed not high' },
                             { value: 'HIGH', label: 'High recurrence risk' }
                           ]}
                         />
@@ -1411,6 +1414,17 @@
 
             )}
 
+            {isIndiaRegion(regulatoryRegion) && form.indication === 'EXTENDED_VTE' && (
+              <div className="ci-subsection">
+                <SectionHeading title="Extended VTE prevention" description="Document prior treatment from the clinical record. Unknown inputs must remain unknown." />
+                <div className="ci-form-grid">
+                  <YesNoField label="Prior DVT/PE treatment course completed?" name="priorVteTreatmentCompleted" value={form.priorVteTreatmentCompleted} onChange={update} />
+                  <NumberField label="Completed standard DVT/PE treatment" name="completedTreatmentMonths" value={form.completedTreatmentMonths} onChange={update} unit="months" min={0} />
+                  <SelectField label="Rivaroxaban recurrence risk assessment" name="extendedVteRecurrenceRisk" value={form.extendedVteRecurrenceRisk} onChange={update} options={[{value:'',label:'Not assessed'},{value:'STANDARD',label:'Confirmed standard recurrence risk'},{value:'HIGH',label:'High recurrence risk'}]} />
+                </div>
+              </div>
+            )}
+
             {form.indication === 'LVT' && (
 
               <div className="ci-subsection">
--- a/frontend/src/components/indiaAdaptiveQuestionnaire.mjs
+++ b/frontend/src/components/indiaAdaptiveQuestionnaire.mjs
@@ -103,6 +103,26 @@
     priority: 'CLINICIAN_ADJUDICATION',
     clinicalRationale: 'Pradaxa India PI §4.2 specifies individualized clinician choice between 150 mg and 110 mg BID.',
   },
+  priorVteTreatmentCompleted: {
+    id: 'Q_EXTENDED_VTE_PRIOR_COMPLETION',
+    fieldPath: 'clinicalInfo.priorVteTreatmentCompleted',
+    label: 'Prior DVT/PE treatment completion',
+    prompt: 'Confirm completion from the clinical record; do not assume or estimate.',
+    inputType: 'select',
+    options: [{ value: 'Yes', label: 'Completion confirmed' }, { value: 'No', label: 'Not completed' }, { value: 'Unknown', label: 'Unknown' }],
+    priority: 'ESSENTIAL_DOSE_AND_ELIGIBILITY',
+    clinicalRationale: 'Extended recurrence prevention requires prior treatment documentation.',
+  },
+  completedTreatmentMonths: {
+    id: 'Q_EXTENDED_VTE_PRIOR_MONTHS',
+    fieldPath: 'clinicalInfo.completedTreatmentMonths',
+    label: 'Completed prior DVT/PE treatment duration',
+    prompt: 'Enter verified duration in months from the clinical record.',
+    inputType: 'number',
+    unitHint: 'months',
+    priority: 'ESSENTIAL_DOSE_AND_ELIGIBILITY',
+    clinicalRationale: 'Apixaban and rivaroxaban extended dose pathways require completion of at least six months of prior treatment.',
+  },
   extendedVteRecurrenceRisk: {
     id: 'Q_EXTENDED_VTE_RISK',
     fieldPath: 'clinicalInfo.extendedVteRecurrenceRisk',
@@ -233,8 +253,19 @@
     }
   }
 
-  if (ctx.indication === 'EXTENDED_VTE' && !['LOW', 'STANDARD', 'HIGH'].includes(String(ctx.clinicalInfo?.extendedVteRecurrenceRisk || '').toUpperCase())) {
-    pushQ(QUESTIONS_CATALOG.extendedVteRecurrenceRisk, ['Rivaroxaban']);
+  const extended = ctx.indication === 'EXTENDED_VTE' || (['DVT', 'PE'].includes(ctx.indication) && String(ctx.clinicalInfo?.treatmentPhase || '').toUpperCase() === 'EXTENDED');
+  if (extended) {
+    const priorDone = ctx.clinicalInfo?.priorVteTreatmentCompleted;
+    const months = ctx.clinicalInfo?.completedTreatmentMonths;
+    if (![true, 1, 'Yes', 'YES', 'true', 'TRUE', '1'].includes(priorDone)) {
+      pushQ(QUESTIONS_CATALOG.priorVteTreatmentCompleted, ['Apixaban', 'Rivaroxaban', 'Dabigatran']);
+    }
+    if (months === undefined || months === null || months === '' || !Number.isFinite(Number(months)) || Number(months) < 6) {
+      pushQ(QUESTIONS_CATALOG.completedTreatmentMonths, ['Apixaban', 'Rivaroxaban']);
+    }
+    if (!['LOW', 'STANDARD', 'HIGH'].includes(String(ctx.clinicalInfo?.extendedVteRecurrenceRisk || '').toUpperCase())) {
+      pushQ(QUESTIONS_CATALOG.extendedVteRecurrenceRisk, ['Rivaroxaban']);
+    }
   }
 
   const dabCard = cards.find((c) => c.drug === 'Dabigatran');
--- a/frontend/src/components/indiaHybridAdaptiveEngine.mjs
+++ b/frontend/src/components/indiaHybridAdaptiveEngine.mjs
@@ -800,6 +800,8 @@
       initialParenteralDays: ctx.clinicalInfo?.initialParenteralDays || null,
       dabigatranBleedSelection: ctx.clinicalInfo?.dabigatranBleedSelection || null,
       extendedVteRecurrenceRisk: ctx.clinicalInfo?.extendedVteRecurrenceRisk || null,
+      priorVteTreatmentCompleted: ctx.clinicalInfo?.priorVteTreatmentCompleted ?? null,
+      completedTreatmentMonths: ctx.clinicalInfo?.completedTreatmentMonths ?? null,
       currentAnticoagulant: ctx.clinicalInfo?.currentAnticoagulant || null,
     },
     renalCautionConfirmed: ctx.renalCautionConfirmed,
```

## Reproducer and review regression harness

Save as a temporary root-level `phase-safety.test.mjs` in isolated checkout. Run `node --test phase-safety.test.mjs`. Expected current baseline is 13 pass / 12 fail; expected isolated candidate is 25 pass / 0 fail. Do not add a known-failing test to the production test suite before adjudication.

```javascript
import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateAllIndiaHybridNoacs} from './frontend/src/components/indiaHybridAdaptiveEngine.mjs';
const base={patient:{age:68,sex:'male',weight:72,height:172},clinicalInfo:{indication:'EXTENDED_VTE',mechanicalValve:'No',rheumaticMitralStenosis:'No',activeMajorBleeding:'No',pregnancy:'No',treatmentPhase:'EXTENDED',currentAnticoagulant:'None'},laboratoryVitals:{serumCreatinineRaw:1,serumCreatinineUnit:'mg/dL',serumCreatinine:1,crcl:72,renalFunctionStability:'STABLE',renalReplacementStatus:'NONE',activeBleeding:'No',hepaticDiseaseWithCoagulopathy:'No',childPughCategory:'A'},medicationReconciliationStatus:'EMPTY_CONFIRMED',medications:[]};
const evalCase = fields => evaluateAllIndiaHybridNoacs({...base,clinicalInfo:{...base.clinicalInfo,...fields}});
const card=(r,d)=>r.cards.find(c=>c.drug===d);
const hold=(r,d)=>{assert.equal(card(r,d).dose,null);assert.equal(card(r,d).frequency,null)};
const prior={priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:6,extendedVteRecurrenceRisk:'STANDARD'};
for(const indication of ['EXTENDED_VTE','DVT','PE']){
 for(const [label,fields] of Object.entries({missing:{},unknown:{priorVteTreatmentCompleted:'Unknown',completedTreatmentMonths:''},negative:{priorVteTreatmentCompleted:'No',completedTreatmentMonths:6},short:{priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:5.99},missingDuration:{priorVteTreatmentCompleted:'Yes',completedTreatmentMonths:''}})){
  test(indication+' '+label+' holds apixaban and rivaroxaban',()=>{const r=evalCase({indication,extendedVteRecurrenceRisk:'STANDARD',...fields});hold(r,'Apixaban');hold(r,'Rivaroxaban');hold(r,'Edoxaban');if(['missing','unknown','negative'].includes(label))hold(r,'Dabigatran');});
 }
}
test('confirmed extended course allows only previously supported candidates',()=>{const r=evalCase(prior);assert.equal(card(r,'Apixaban').status,'EVIDENCE_SUPPORTED');assert.equal(card(r,'Rivaroxaban').status,'EVIDENCE_SUPPORTED');assert.equal(card(r,'Dabigatran').status,'EVIDENCE_SUPPORTED');hold(r,'Edoxaban');});
test('unknown extended duration and completion generate distinct digest',()=>{const rs=[{},prior,{...prior,completedTreatmentMonths:5},{...prior,priorVteTreatmentCompleted:'No'}].map(evalCase);assert.equal(new Set(rs.map(r=>r.inputDigest)).size,4);});
test('missing prerequisites requested in follow-up questionnaire',()=>{const ids=evalCase({}).adaptiveQuestionnaire.questions.map(q=>q.id);assert.ok(ids.includes('Q_EXTENDED_VTE_PRIOR_COMPLETION'));assert.ok(ids.includes('Q_EXTENDED_VTE_PRIOR_MONTHS'));assert.ok(ids.includes('Q_EXTENDED_VTE_RISK'));});
for(const indication of ['DVT','PE'])for(const days of ['',4,5])test(indication+' lead-in '+JSON.stringify(days),()=>{const r=evalCase({indication,treatmentPhase:'INITIAL',initialParenteralDays:days});if(days===5)assert.equal(card(r,'Dabigatran').status,'EVIDENCE_SUPPORTED');else hold(r,'Dabigatran');hold(r,'Edoxaban');if(indication==='PE')hold(r,'Rivaroxaban');});
test('active bleeding preserved',()=>{const r=evaluateAllIndiaHybridNoacs({...base,clinicalInfo:{...base.clinicalInfo,...prior,activeMajorBleeding:'Yes'}});for(const c of r.cards)hold(r,c.drug)});
```
