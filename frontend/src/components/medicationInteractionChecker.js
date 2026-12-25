import {indiaIvHaemostasis110} from './indiaProductDdi110.mjs';
// NOACare DDI screening engine
// Curated, region-aware screening for apixaban, dabigatran, edoxaban and rivaroxaban.
// Screening aid only: not a complete interaction database and never prescribes,
// discontinues or changes a dose. Verify current local product information.

import {buildIndiaDdiManagement106} from './indiaDdiManagement106.js';
import {indiaDdiEvidence94} from './indiaDdiEvidence94.mjs';
import {indiaInteraction93} from './indiaDdiEvidence93.mjs';
import {dablexaInteraction92,indiaBleedingStudy92,dabigatranStudiedPairEvidence} from './indiaDdiEvidence92.mjs';
import {indiaRouteIssue, verifiedIndiaInteraction, indiaEliquisInducerPhase, indiaSystemicDualInhibitor} from './indiaDdiEvidence91.mjs';
import {bayerSignal} from './bayerInteraction89.mjs';
import {BAYER_XARELTO_SOURCES} from './indiaBayerXareltoReview.mjs';
import { findIndiaHospitalMedicine } from '../clinicalRules/indiaHospitalFormulary.js';
import { getScreenedOralPair } from './interactionAdjustmentPolicy.js';

import { canonicalInteractionIngredient, classifyInteractionIngredient, normalizeInteractionToken as normalize,
  DDI_RULE_VERSION, pharmacodynamicProductSources, pharmacodynamicRules } from './interactionKnowledgeBase.js';

// Ingredient matching is deliberately exact after normalization. Substring
// matching can incorrectly classify unrelated medicines (for example, a
// longer ingredient whose name merely contains a short alias). Brand names
// must be resolved to verified ingredients before this function is called.
const matchesAny = (name, aliases) => {
  const value = normalize(name);
  if (!value) return false;
  return aliases.some(alias => value === normalize(alias));
};

const reconciliationEvidence = {
  sourceId: 'AHRQ-PSNET-MEDICATION-RECONCILIATION-2024',
  region: 'GENERAL',
  documentTitle: 'AHRQ PSNet: Medication Reconciliation',
  documentType: 'clinical_safety_reference',
  section: 'Background',
  publicationDate: '2024-12-15',
  verificationStatus: 'source_checked',
  url: 'https://psnet.ahrq.gov/primer/medication-reconciliation'
};

const regionLabel = value => {
  const region = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (['US', 'USA', 'UNITED STATES'].includes(region)) return 'USA';
  if (['EU', 'EEA', 'EUROPE', 'EUROPEAN UNION'].includes(region)) return 'EU';
  if (['IN', 'INDIA'].includes(region)) return 'INDIA';
  return 'UNSPECIFIED';
};

// Do not permit array/object coercion to attest a medication route or measurement.
const isConfirmedOral = medication => medication?.routeConfirmed === true &&
  typeof medication?.route === 'string' && normalize(medication.route) === 'oral';
const isDecimalMeasurement = value => typeof value === 'number'
  ? Number.isFinite(value) && value > 0
  : typeof value === 'string' && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()) &&
    Number.isFinite(Number(value.trim())) && Number(value.trim()) > 0;

const severityRank = value => ({
  info: 0,
  review: 1,
  warning: 2,
  high: 3,
  block: 4,
  critical: 5
}[String(value || '').trim().toLowerCase()] ?? 1);

const makeAlert = (severity, title, medicine, explanation, action, code, source) => {
  const evidenceRefs = Array.isArray(source)
    ? source.filter(Boolean)
    : source ? [source] : [];

  return {
    severity, title, medicine, explanation, action, code,
    evidence: evidenceRefs[0] || null,
    evidenceRefs
  };
};

const slug = value => normalize(value).slice(0, 48) || 'source';

// Structured evidence metadata. Version/date are deliberately not invented:
// each label must be refreshed against the current local regulator document.
const source = (region, document, section, note = '') => ({
  sourceId: `NOAC-${slug(region)}-${slug(document)}-${slug(section)}`,
  region,
  documentTitle: document,
  documentType: /FDA/i.test(document) ? 'regulatory_label' :
    /EMA/i.test(document) ? 'regulatory_product_information' :
    /guideline/i.test(document) ? 'clinical_guideline' : 'local_product_information',
  section,
  version: null,
  publicationDate: null,
  verificationStatus: 'requires_current_document_verification',
  note
});

// Literature records are kept distinct from regulatory product information.
// Bibliographic details and relevant sections were checked against the
// documents supplied for Phase21M. These records do not replace current
// country-specific product information or regulator-label verification.
const literatureSource = (
  region,
  documentTitle,
  documentType,
  section,
  publicationDate,
  note = ''
) => ({
  sourceId: `NOAC-${slug(region)}-${slug(documentTitle)}-${slug(section)}`,
  region,
  documentTitle,
  documentType,
  section,
  version: null,
  publicationDate,
  verificationStatus: 'bibliographic_source_identified_content_reviewed_not_regulatory_label',
  note
});

const bleedingEvidence = (region, interactionType) => {
  const isAntiplatelet = interactionType === 'antiplatelet';

  const references = [
    literatureSource(
      'INTERNATIONAL',
      'Drug-Drug Interactions of Direct Oral Anticoagulants (DOACs): From Pharmacological to Clinical Practice',
      'peer_reviewed_review',
      isAntiplatelet
        ? 'Section 4: Potential Drug-Drug Interaction with Antiplatelet Agents'
        : 'Section 5: Potential Drug-Drug Interaction with Nonsteroidal Anti-Inflammatory Drugs',
      '2022-05-24',
      'Ferri et al. Pharmaceutics. 2022;14:1120. DOI: 10.3390/pharmaceutics14061120. Secondary literature, not a regulator label.'
    ),
    literatureSource(
      'INTERNATIONAL',
      'Drug-Drug Interactions with Direct Oral Anticoagulants',
      'peer_reviewed_review',
      isAntiplatelet
        ? 'Concomitant antiplatelet agents and bleeding risk'
        : 'Concomitant NSAID use and bleeding risk',
      '2020',
      'Foerster et al. Clinical Pharmacokinetics. 2020. DOI: 10.1007/s40262-020-00879-x. Secondary literature, not a regulator label.'
    )
  ];

  if (region === 'EU') {
    references.push(literatureSource(
      'EU',
      'The European Heart Rhythm Association Practical Guide on the Use of Non-Vitamin K Antagonist Oral Anticoagulants in Patients with Atrial Fibrillation',
      'professional_practical_guide',
      isAntiplatelet
        ? 'Co-medications; patients with atrial fibrillation and coronary artery disease'
        : 'Co-medications; NSAID use and bleeding-risk considerations',
      '2021',
      'Steffel et al. Europace. 2021;23:1612-1676. DOI: 10.1093/europace/euab065. Professional practical guide, not an EMA product label.'
    ));
  }

  if (region === 'INDIA' && isAntiplatelet) {
    references.push(literatureSource(
      'INDIA',
      'Expert Recommendations on the Usage of Nonvitamin K Antagonist Oral Anticoagulants (NOACs) from India: Current Perspective and Future Direction',
      'indian_expert_recommendation',
      'Expert group recommendations: NOAC therapy with concomitant antiplatelet treatment in AF and ACS/PCI',
      '2022-02-08',
      'Singh et al. Cardiology and Therapy. 2022;11:49-79. DOI: 10.1007/s40119-022-00254-w. Indian expert recommendations, not CDSCO product information.'
    ));
  }

  return references;
};
const NOAC_NAMES = ['apixaban', 'dabigatran', 'edoxaban', 'rivaroxaban'];

export function analyzeNoacInteractions({
  anticoagulant = 'None',
  medications,
  medicationReconciliationStatus = 'NOT_PERFORMED',
  crcl = null,
  indication = '',
  treatmentPhase, priorVteTreatmentCompleted, completedTreatmentMonths,
  regulatoryRegion = '',
  anticoagulantDose = '',
  anticoagulantFrequency = '',
  indiaProduct = null
} = {}) {
  const alerts = [];
  const managementEntries = [];
  const seen = new Map();
  const reconciledIngredientEntries = new Set();
  const region = regionLabel(regulatoryRegion);
  const noac = typeof anticoagulant === 'string' ? normalize(anticoagulant) : '';
  const isApixaban = noac === 'apixaban';
  const isDabigatran = noac === 'dabigatran';
  const isEdoxaban = noac === 'edoxaban';
  const isRivaroxaban = noac === 'rivaroxaban';
  const hasNoac = NOAC_NAMES.includes(noac);
  const indicationKey = typeof indication === 'string' ? normalize(indication) : '';
  const phaseContext={treatmentPhase,priorVteTreatmentCompleted,completedTreatmentMonths};
  const isNvaf = ['nvaf', 'af', 'atrialfibrillation', 'nonvalvularaf'].includes(indicationKey);
  const isVte = ['dvt', 'pe', 'vte', 'dvtpe'].includes(indicationKey);
  const hasValidCrcl = isDecimalMeasurement(crcl);
  const renalValue = hasValidCrcl ? Number(crcl) : null;
  const medicationListProvided = Array.isArray(medications);
  const normalizedMeds = medicationListProvided ? medications : [];
  const reconciliationStatus = typeof medicationReconciliationStatus === 'string'
    ? medicationReconciliationStatus.trim().toUpperCase() : 'NOT_PERFORMED';
  const coverageIssues = [];
  const markCoverageIncomplete = (reason) => {
    if (!coverageIssues.includes(reason)) coverageIssues.push(reason);
  };
  const reconciliationConfirmed = medicationListProvided && (
    normalizedMeds.length === 0
      ? reconciliationStatus === 'EMPTY_CONFIRMED'
      : reconciliationStatus === 'COMPLETE'
  );
  if (!reconciliationConfirmed) markCoverageIncomplete('MEDICATION_RECONCILIATION_NOT_CONFIRMED');

  let alertEvents = 0;
  const addAlert = alert => {
    alertEvents += 1;
    const medicineKey = normalize(alert.medicine || '');
    // Collapse repeated rules for the same medicine and rule code. Preserve
    // every distinct evidence item rather than discarding its provenance.
    const key = [medicineKey, alert.code || normalize(alert.title)].join('|');
    const existing = seen.get(key);
    const evidenceItems = [];
  const initialEvidenceSeen = new Set();

  [alert.evidence, ...(alert.evidenceRefs || [])].filter(Boolean).forEach(item => {
    const evidenceKey = item.sourceId ||
      [item.region, item.documentTitle || item.document, item.section].join('|');

    if (!initialEvidenceSeen.has(evidenceKey)) {
      initialEvidenceSeen.add(evidenceKey);
      evidenceItems.push(item);
    }
  });
    if (!existing) {
      const normalizedAlert = {
        ...alert,
        ruleVersion: region==='INDIA'?DDI_RULE_VERSION+'-IN94':DDI_RULE_VERSION,
        evidenceRefs: evidenceItems,
        evidence: evidenceItems[0] || null
      };
      seen.set(key, normalizedAlert);
      alerts.push(normalizedAlert);
      return;
    }
    const combined = [...(existing.evidenceRefs || []), ...evidenceItems];
    const unique = [];
    const evidenceSeen = new Set();
    combined.forEach(item => {
      const evidenceKey = item.sourceId || [item.region, item.documentTitle || item.document, item.section].join('|');
      if (!evidenceSeen.has(evidenceKey)) {
        evidenceSeen.add(evidenceKey);
        unique.push(item);
      }
    });
    const severityDifference = severityRank(alert.severity) - severityRank(existing.severity);
    if (severityDifference > 0 || (severityDifference === 0 && alert.labelDisposition && !existing.labelDisposition)) {
      Object.assign(existing, alert);
    }
    existing.evidenceRefs = unique;
    existing.evidence = unique[0] || null;
  };

  if (!hasNoac) {
    return {
      checkedAnticoagulant: anticoagulant,
      regulatoryRegion: region,
      alerts: [], alertCount: 0,
      screeningStatus: 'NOT_RUN',
      screeningCompleted: false,
      coverageIncomplete: true,
      coverageIssues: ['NO_NOAC_SELECTED'],
      reviewStatus: 'NOAC not selected',
      disclaimer: 'Select apixaban, dabigatran, edoxaban or rivaroxaban. This is a limited screening aid, not a complete interaction database.'
    };
  }

  if (region === 'UNSPECIFIED') {
    markCoverageIncomplete('REGION_NOT_SELECTED');
    addAlert(makeAlert(
      'warning', 'Prescribing region not selected', anticoagulant,
      'Interaction management differs between approved product information in India, the USA and the EU.',
      'Select the applicable region before interpreting region-specific interaction advice.',
      'REGION_NOT_SELECTED'
    ));
  }

  if (!hasValidCrcl) {
    markCoverageIncomplete('CRCL_MISSING_OR_INVALID');
    addAlert(makeAlert(
      'warning', 'Renal function unavailable for interaction review', anticoagulant,
      'Renal function can materially alter NOAC exposure and interaction management, particularly for dabigatran.',
      'Enter a valid Cockcroft–Gault CrCl. Do not substitute eGFR when the product information specifies CrCl.',
      'CRCL_MISSING'
    ));
  }

  const confirmedIndiaProduct = region === 'INDIA' &&
    indiaProduct?.currentLabelAndAuthorizationConfirmed === true &&
    ((isApixaban && indiaProduct.profile === 'PFIZER_INDIA_PI') ||
      (isRivaroxaban && indiaProduct.profile === 'RIVAXA'));
  if (region === 'INDIA' && !confirmedIndiaProduct) {
    markCoverageIncomplete('INDIA_LABEL_CONFIRMATION_REQUIRED');
    addAlert(makeAlert(
      'review', 'Verify the current Indian product information', anticoagulant,
      'The engine applies established interaction mechanisms and the curated evidence below, but India-specific approved inserts can differ by manufacturer and product. A complete current Indian insert for every NOAC interaction has not been independently validated in this build.',
      'Confirm the exact marketed brand/manufacturer insert and its interaction section before making a clinical decision. Do not import a US or EU dose instruction automatically.',
      'INDIA_LABEL_CONFIRMATION_REQUIRED',
      source('INDIA', 'Current brand-specific Indian package insert / CDSCO-approved product information', 'Drug interactions', 'Local label confirmation required; no automatic dose changes.')
    ));
  }

  normalizedMeds.forEach((medication, medicationIndex) => {
    // Accept the object shapes emitted by the medication catalogue, RxNorm
    // resolver and assessment form. A missing `.name` must not silently skip
    // a medicine that carries `genericName`, `ingredient` or `displayName`.
    const identityFields = typeof medication === 'string' ? [medication] : [
      medication?.genericName, medication?.activeIngredient,
      medication?.active_ingredient, medication?.ingredient,
      medication?.name, medication?.displayName
    ];
    const malformedIdentity = identityFields.some(value =>
      value != null && value !== '' && typeof value !== 'string');
    const displayName = identityFields.find(value =>
      typeof value === 'string' && value.trim())?.trim() || '';
    const malformedRoute = medication?.route != null &&
      typeof medication.route !== 'string';
    if (malformedIdentity || malformedRoute) {
      markCoverageIncomplete('MEDICATION_METADATA_INVALID_TYPE');
      addAlert(makeAlert(
        'review', 'Medication identity or route is not a valid text field',
        displayName || `Medication ${medicationIndex + 1}`,
        'The medication record contains a non-text identity or route. JavaScript coercion cannot establish a verified drug or oral exposure.',
        'Correct the medication record, verify the ingredient and route, and repeat reconciliation before interpreting a dose candidate.',
        'MEDICATION_METADATA_INVALID_TYPE', reconciliationEvidence
      ));
    }

    const isRxNormMedicine = medication?.source === 'RxNorm' || Boolean(medication?.rxnormId);
    const ingredientNames = Array.isArray(medication?.ingredients)
      ? medication.ingredients.map(item => {
          const name = typeof item === 'string' ? item : item?.name || item?.genericName || item?.ingredient;
          return typeof name === 'string' ? name.trim() : '';
        })
      : [];
    const hasMalformedIngredientList = medication?.ingredients != null && !Array.isArray(medication.ingredients);
    const hasDeclaredResolutionStatus = medication?.ingredientResolutionStatus != null &&
      medication.ingredientResolutionStatus !== '';
    const hasStructuredIngredients = isRxNormMedicine || ingredientNames.length > 0 ||
      hasMalformedIngredientList || hasDeclaredResolutionStatus;
    const ingredientsVerified = medication?.ingredientResolutionStatus === 'resolved' &&
      ingredientNames.length > 0 && ingredientNames.every(name => normalize(name));

    let identityConflict = false;
    // India-only identity consistency gate. Never substitute a brand for a verified
    // active ingredient or infer a combination's composition. Keep existing alerts.
    if (region === 'INDIA' && medication && typeof medication === 'object' && !Array.isArray(medication)) {
      const canonical = value => {
        const id = canonicalInteractionIngredient(value);
        return id === 'dabigatranetexilate' ? 'dabigatran' : id;
      };
      const explicit = [medication.genericName, medication.activeIngredient,
        medication.active_ingredient, medication.ingredient]
        .filter(value => typeof value === 'string' && value.trim()).map(canonical);
      const declared = new Set(explicit);
      const verified = new Set(ingredientNames.filter(Boolean).map(canonical));
      // Exact recognized ingredient or existing hospital formulary brand, solely
      // as a contradiction signal; not a product authorization or mapping.
      const knownNames = [medication.name, medication.displayName]
        .filter(value => typeof value === 'string' && value.trim())
        .map(value => {
          const bare = value.trim().replace(/\s+\d{1,4}(?:\.\d{1,3})?(?:\s*mg)?$/i, '');
          const formulary = findIndiaHospitalMedicine(bare);
          if (formulary) return canonical(formulary.ingredient);
          const id = canonical(bare);
          return Object.values(classifyInteractionIngredient(bare)).some(Boolean) || NOAC_NAMES.includes(id) ? id : null;
        }).filter(Boolean);
      const conflict = declared.size > 1 ||
        (ingredientsVerified && [...declared, ...knownNames].some(id => !verified.has(id))) ||
        (!hasStructuredIngredients && declared.size > 0 && knownNames.some(id => !declared.has(id))) ||
        new Set(knownNames).size > 1 && !ingredientsVerified;
      if (conflict) {
        identityConflict = true;
        markCoverageIncomplete('INDIA_MEDICATION_IDENTITY_CONFLICT');
        addAlert(makeAlert('review', 'Conflicting medication identity — Indian assessment',
          displayName || `Medication ${medicationIndex + 1}`,
          'Recorded ingredient or known medicine identity disagrees with another identity field or the resolved ingredient list.',
          'Verify the actual pack and medication record, correct the discrepancy and repeat reconciliation. Do not rely on the screened regimen until resolved.',
          'INDIA_MEDICATION_IDENTITY_CONFLICT', reconciliationEvidence));
      }
    }

    if (!displayName && !hasStructuredIngredients) {
      markCoverageIncomplete('MEDICATION_ENTRY_UNIDENTIFIED');
      addAlert(makeAlert(
        'review',
        'Medication entry could not be identified',
        `Medication ${medicationIndex + 1}`,
        'A medication entry was supplied but NOACare could not identify its name or active ingredient. This entry was not screened.',
        'Resolve the medication name and active ingredient before relying on the DDI assessment.',
        'MEDICATION_ENTRY_UNIDENTIFIED'
      ));
      return;
    }

    // Never fall back to the product display name for a structured entry with an
    // incomplete ingredient list. Screen any verified members to retain alerts.
    if (hasStructuredIngredients && !ingredientsVerified) {
      const issue = isRxNormMedicine ? 'RXNORM_INGREDIENT_UNRESOLVED' : 'STRUCTURED_INGREDIENT_UNRESOLVED';
      markCoverageIncomplete(issue);
      addAlert(makeAlert(
        'review',
        'Active ingredient could not be verified',
        displayName || `Medication ${medicationIndex + 1}`,
        'The structured medication entry contains unverified or incomplete active ingredient information. Ingredient-level screening remains incomplete.',
        'Manually verify the active ingredient and formulation against the package/medication record or an authoritative drug reference. Do not interpret the absence of a specific interaction alert as evidence of safety.',
        issue
      ));
      if (medication?.ingredientResolutionStatus !== 'resolved') return;
    }

    // Verified structured products are screened ingredient-by-ingredient.
    // Manually entered medicines retain the curated name-based fallback.
    const screeningNames = hasStructuredIngredients ? ingredientNames.filter(name => normalize(name)) : [displayName];
    const fixedHcvCombination = ingredientsVerified && screeningNames.length === 2 &&
      screeningNames.some(name => matchesAny(name, ['glecaprevir'])) &&
      screeningNames.some(name => matchesAny(name, ['pibrentasvir']));
    screeningNames.forEach(name => {
      const ingredientKey = canonicalInteractionIngredient(name);
      if (region === 'INDIA') {
        const route=typeof medication?.route==='string'?medication.route.trim().toLowerCase():'';
        const parenteral=['heparin','unfractionatedheparin','enoxaparin','dalteparin','fondaparinux'].includes(ingredientKey);
        const systemic=indiaSystemicDualInhibitor(ingredientKey,medication?.route,medication?.routeConfirmed)||medication?.routeConfirmed===true&&(parenteral?(['heparin','unfractionatedheparin'].includes(ingredientKey)?['intravenous','subcutaneous'].includes(route):route==='subcutaneous'):indiaIvHaemostasis110(ingredientKey)?route==='intravenous':route==='oral');
        managementEntries.push({name,medicationIndex,route,systemic,verified:!identityConflict&&!malformedIdentity&&!malformedRoute&&(!hasStructuredIngredients||ingredientsVerified)});
        const issue = indiaRouteIssue(ingredientKey, medication?.route, medication?.routeConfirmed);
        if (issue) markCoverageIncomplete(issue);
        if(indiaIvHaemostasis110(ingredientKey)&&route!=='intravenous')markCoverageIncomplete('INDIA_EXPOSURE_ROUTE_CONFLICT');
        const finding = confirmedIndiaProduct && verifiedIndiaInteraction(
          indiaProduct.profile, ingredientKey, isConfirmedOral(medication), indicationKey, phaseContext
        );
        if (finding) {
          const evidence = finding.source;
          const alert = makeAlert(finding.severity, evidence.title+' • interaction review', name,
            finding.mechanism, finding.management, finding.code, {
              ...source('INDIA', evidence.title, evidence.section), url:evidence.url,
              version:evidence.version, verificationStatus:'primary_label_checked'
            });
          alert.labelDisposition = finding.disposition;
          addAlert(alert);
        }
      }
      if (reconciledIngredientEntries.has(ingredientKey)) {
        markCoverageIncomplete('DUPLICATE_MEDICATION_INGREDIENT');
        addAlert(makeAlert(
          'review', 'Possible duplicate active ingredient', ingredientKey,
          'The active ingredient is repeated within a combination record or across reconciled medication records.',
          'Verify dose, formulation, route and whether both records describe a deliberate regimen before relying on a dose candidate.',
          'DUPLICATE_MEDICATION_INGREDIENT', reconciliationEvidence
        ));
      } else {
        reconciledIngredientEntries.add(ingredientKey);
      }
      const category = normalize(medication.category || '');
      const classes = classifyInteractionIngredient(name);
      const {
        strongDualInhibitors: isStrongDualInhibitor,
        strongDualInducers: isStrongDualInducer,
        pgpInhibitors: isPgpInhibitor
      } = classes;
      const initialAlertEvents = alertEvents;
    const isClarithromycin = matchesAny(name, ['clarithromycin']);
    const isErythromycin = matchesAny(name, ['erythromycin']);
    const screenedIndiaClarithromycin = isApixaban && isClarithromycin && confirmedIndiaProduct &&
      normalizedMeds.length === 1 && screeningNames.length === 1 &&
      isConfirmedOral(medication);

    if (isDabigatran && region === 'EU' && fixedHcvCombination &&
        matchesAny(name, ['glecaprevir', 'pibrentasvir'])) {
      addAlert({
        ...makeAlert(
          'block', 'Pradaxa – contraindicated fixed-dose P-gp inhibitor combination', 'glecaprevir/pibrentasvir',
          'The confirmed fixed-dose combination can increase dabigatran exposure and bleeding risk through P-gp inhibition.',
          'The EMA Pradaxa label contraindicates coadministration. Obtain prescriber review; do not substitute a reduced dose.',
          'EU_PRADAXA_FIXED_DOSE_GLECAPREVIR_PIBRENTASVIR', {
            ...source('EU', 'EMA Pradaxa Summary of Product Characteristics', '4.3 and 4.5'),
            verificationStatus: 'primary_label_checked',
            url: 'https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf#page=79'
          }
        ),
        labelDisposition: 'CONTRAINDICATED'
      });
    }

    if(region==='INDIA'){
      const finding=dablexaInteraction92({drug:noac,profile:indiaProduct?.profile,ingredient:ingredientKey,
        route:medication?.route,confirmed:medication?.routeConfirmed,crcl:hasValidCrcl?renalValue:null,indication:indicationKey});
      if(finding){
        markCoverageIncomplete('INDIA_DABLEXA_ADJUDICATION_REQUIRED');
        addAlert(makeAlert(finding.severity,'Dablexa India • product-specific evidence review',name,
          finding.detail,finding.action,'INDIA92_DABLEXA_'+finding.code,finding.evidence));
      }
    }

    if(region==='INDIA'){
      for(const finding of indiaInteraction93({drug:noac,profile:indiaProduct?.profile,ingredient:ingredientKey,
        route:medication?.route,confirmed:medication?.routeConfirmed,indication:indicationKey,classes})){
        markCoverageIncomplete('INDIA93_EVIDENCE_REVIEW_REQUIRED');
        addAlert(makeAlert(finding.severity,finding.title,name,finding.detail,finding.action,finding.code,finding.evidence));
      }
    }

    // Documentary Indian product evidence: never a clearance or dose adjustment.
    if (region === 'INDIA' && (isDabigatran || isEdoxaban)) {
      const rules = isDabigatran ? [
        ['CONTRAINDICATION', ['ketoconazole','systemic ketoconazole','cyclosporine','ciclosporin','itraconazole','dronedarone'], '4.3 and 4.5, pp. 8 and 13', 13, true, 'AFOGATRAN lists systemic exposure to these inhibitors as contraindicated.'],
        ['NOT_RECOMMENDED', ['tacrolimus','ritonavir'], '4.5, pp. 13 and 15', 13, true, 'AFOGATRAN advises against concomitant use.'],
        ['INDUCER_AVOID', ['rifampicin','rifampin','carbamazepine','phenytoin',"St John's wort",'hypericum perforatum'], '4.5, p. 15', 15, true, 'AFOGATRAN advises avoiding P-gp induction because exposure may decrease.'],
        ['EXPOSURE_REVIEW', ['verapamil','amiodarone','quinidine','clarithromycin','ticagrelor','posaconazole'], '4.4 and 4.5, pp. 8–9 and 13–15', 13, false, 'AFOGATRAN describes increased exposure or limited evidence; review bleeding risk, renal function and formulation-specific instructions.']
      ] : [
        ['DISCORDANT_PGP', ['ritonavir','azithromycin','clarithromycin','itraconazole','diltiazem'], '4.2 and 4.5', null, true, 'Supexa OD lists additional inhibitors in section 4.2 not consistently addressed by the section 4.5 reduction list; HIV protease inhibitor use is unstudied.'],
        ['REDUCTION_REVIEW', ['cyclosporine','ciclosporin','dronedarone','erythromycin','ketoconazole','systemic ketoconazole'], '4.2 and 4.5', null, false, 'Supexa OD describes a reduced regimen for these inhibitors. Reconcile other criteria and avoid stacking reductions.'],
        ['NO_EXTRA_REDUCTION', ['quinidine','verapamil','amiodarone'], '4.5', null, false, 'Supexa OD does not specify an extra reduction solely for these inhibitors; other clinical criteria still apply.'],
        ['INDUCER_CAUTION', ['rifampicin','rifampin','phenytoin','carbamazepine','phenobarbital',"St John's wort",'hypericum perforatum'], '4.5', null, true, 'Supexa OD advises caution with P-gp inducers because exposure may decrease.']
      ];
      const fixedCombination = isDabigatran && fixedHcvCombination && matchesAny(name,['glecaprevir','pibrentasvir']);
      const finding = fixedCombination ? ['CONTRAINDICATION', [], '4.3 and 4.5, pp. 8 and 13', 13, true, 'AFOGATRAN lists the fixed-dose glecaprevir/pibrentasvir combination as contraindicated.'] : rules.find(row=>matchesAny(name,row[1]));
      if (finding) {
        const [code, , section, page, highPriority, detail] = finding;
        const document = isDabigatran ? 'Torrent AFOGATRAN PI' : 'Zuventus Supexa OD manufacturer information';
        const url = isDabigatran ? `https://www.torrentpharma.com/docs/Dabigatran_PI_2dda4d0a18.pdf#page=${matchesAny(name,['ritonavir'])?15:page}` : 'https://www.zuventus.com/products/supexa-od-15-tablets';
        markCoverageIncomplete('INDIA_DOCUMENTARY_PRODUCT_REVIEW_REQUIRED');
        addAlert(makeAlert(highPriority && isConfirmedOral(medication) ? 'high' : 'review',
          `${document}: ${code.toLowerCase().replaceAll('_',' ')} reference`, name, detail,
          'Verify actual brand, current controlled label, indication, route and full regimen. This documentary alert does not establish a contraindication for an unverified pack or authorize any dose.',
          `INDIA_${isDabigatran?'AFOGATRAN':'SUPEXA'}_${code}_REFERENCE`, {
            ...source('INDIA',document,section),url,version:isDabigatran?'February 2026':null,
            verificationStatus:'primary_label_checked',note:'Documentary reference only; current product authorization and clinical adjudication pending.'
          }));
      }
    }

    // Explicit clarithromycin exceptions are handled before broad inhibitor rules.
    if (isClarithromycin) {
      if (isApixaban && ['USA', 'EU'].includes(region)) {
        addAlert(makeAlert(
          'info', 'Clarithromycin – no routine apixaban dose adjustment in this label', name,
          region === 'USA'
            ? 'The US apixaban prescribing information specifically states that no dose adjustment is necessary with clarithromycin, despite its P-gp and strong CYP3A4 inhibition.'
            : 'The EU apixaban product information lists clarithromycin among agents not considered strong inhibitors of both pathways for which no apixaban dose adjustment is required.',
          'Do not automatically reduce apixaban solely because clarithromycin is present. Review the full medication list, bleeding risk, renal/hepatic status and current product information.',
          'APIXABAN_CLARITHROMYCIN_LABEL_EXCEPTION',
          source(region, region === 'USA' ? 'FDA Eliquis Prescribing Information' : 'EMA Eliquis Summary of Product Characteristics', region === 'USA' ? '7.1' : '4.5')
        ));
      } else if (screenedIndiaClarithromycin) {
        addAlert(makeAlert(
          'info', 'Clarithromycin – Pfizer India Eliquis label dose instruction', name,
          'The confirmed Pfizer India insert describes increased apixaban exposure with clarithromycin. Its non-dual-strong inhibitor provision does not require a routine apixaban dose adjustment.',
          'Review the baseline regimen and bleeding risk. Do not reduce the dose solely for this documented oral coadministration.',
          'APIXABAN_INDIA_CLARITHROMYCIN_LABEL_INSTRUCTION', {
            ...source('INDIA', 'Pfizer India Eliquis PI', '4.5, p. 9'),
            version: 'April 2025', verificationStatus: 'primary_label_checked',
            url: 'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=9'
          }
        ));
      } else if (isRivaroxaban && region === 'USA') {
        addAlert(makeAlert(
          'info', 'Clarithromycin – US label exception', name,
          'The US rivaroxaban prescribing information states that no special precautions are necessary with clarithromycin based on pharmacokinetic data and the expected effect on bleeding risk.',
          'Do not automatically classify this as a contraindicated combination under the US label. Continue the usual patient-specific bleeding and renal review.',
          'RIVAROXABAN_CLARITHROMYCIN_US_EXCEPTION',
          source('USA', 'FDA Xarelto / rivaroxaban Prescribing Information', '7.2')
        ));
      } else if (isRivaroxaban && ['EU', 'INDIA'].includes(region)) {
        addAlert(makeAlert(
          'warning', 'Clarithromycin – context-dependent rivaroxaban interaction', name,
          'Clarithromycin can increase rivaroxaban exposure. EU and Indian product information describe the interaction as potentially important in high-risk patients; renal impairment can increase concern.',
          `Review Cockcroft–Gault CrCl (${hasValidCrcl ? `${renalValue.toFixed(1)} mL/min` : 'not available'}), dose, bleeding risk and the exact local product insert. Do not make an automatic dose change.`,
          'RIVAROXABAN_CLARITHROMYCIN_CONTEXT_REVIEW',
          confirmedIndiaProduct ? {
            ...source('INDIA', 'Abbott Rivaxa PI', '4.5, p. 7'),
            version: 'Version 5.0, 30 May 2024',
            url: 'https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf#page=7',
            verificationStatus: 'primary_label_checked'
          } : source(region, region === 'EU' ? 'EMA Xarelto Summary of Product Characteristics' : 'Indian rivaroxaban product information — exact current source not verified', '4.5')
        ));
      } else if (isDabigatran) {
        const highRisk = hasValidCrcl && ((isNvaf && renalValue < 30) || (isVte && renalValue < 50));
        addAlert(makeAlert(
          highRisk ? 'high' : 'review', 'Clarithromycin – dabigatran P-gp interaction review', name,
          `Clarithromycin inhibits P-gp and may increase dabigatran exposure. ${hasValidCrcl ? `Recorded CrCl: ${renalValue.toFixed(1)} mL/min.` : 'CrCl is unavailable.'} US label management is indication- and renal-function-specific; the EU/local label must also be checked.`,
          'For US NVAF, the label does not require dose adjustment for clarithromycin itself; avoid P-gp inhibitor combinations at the label renal thresholds. For VTE, check the stricter CrCl-specific restriction. Verify the selected regional label; do not apply a generic dose change.',
          'DABIGATRAN_CLARITHROMYCIN_RENAL_REVIEW',
          source(region, region === 'USA' ? 'FDA Pradaxa Prescribing Information' : 'Regional dabigatran product information', region === 'USA' ? '7.1–7.2' : '4.5')
        ));
      } else if (isEdoxaban) {
        const usVteClarithromycin = region === 'USA' && isVte;
        addAlert(makeAlert(
          usVteClarithromycin ? 'high' : 'review',
          usVteClarithromycin
            ? 'Edoxaban – clarithromycin in US DVT/PE treatment'
            : 'Clarithromycin – edoxaban interaction review',
          name,
          usVteClarithromycin
            ? 'The US SAVAYSA DVT/PE clinical-study dose-reduction criteria included short-term concomitant clarithromycin. The exact duration and full regimen must be checked; this is not the NVAF pathway.'
            : 'Clarithromycin may affect edoxaban exposure. It is not one of the four named EU Lixiana dose-reduction agents. US NVAF and US VTE have different interaction pathways.',
          usVteClarithromycin
            ? 'High-priority prescriber/pharmacist review. Confirm that this is DVT/PE treatment, that clarithromycin use is short-term, and verify the current FDA label. Do not automatically change the edoxaban dose.'
            : 'Check indication, region, renal function, weight, concomitant-drug duration and exact product information. Do not automatically reduce edoxaban for clarithromycin alone.',
          usVteClarithromycin
            ? 'EDOXABAN_US_VTE_CLARITHROMYCIN_REVIEW'
            : 'EDOXABAN_CLARITHROMYCIN_REVIEW',
          source(region, region === 'EU' ? 'EMA Lixiana Summary of Product Characteristics' : region === 'USA' ? 'FDA Savaysa Prescribing Information' : 'Indian edoxaban product information — not verified', region === 'USA' ? '2.2 and 14.2' : '4.2 and 4.5')
        ));
      }
    }

    // Apixaban: combined strong P-gp/CYP3A4 inhibitors.
    // US label dose pathway is only described when the entered apixaban
    // dose AND frequency match a label-defined twice-daily regimen.
    if (isApixaban && isStrongDualInhibitor && !isClarithromycin) {
      const doseMatch = (typeof anticoagulantDose === 'string' ? anticoagulantDose.trim() : '')
        .match(/^(2\.5|5|10)\s*mg$/i);
      const apixabanDoseMg = doseMatch ? Number(doseMatch[1]) : null;
      const frequencyKey = typeof anticoagulantFrequency === 'string'
        ? normalize(anticoagulantFrequency) : '';
      const isTwiceDaily = ['twicedaily', 'every12hours', 'bid'].includes(frequencyKey);

      const namedOralInhibitor = matchesAny(name, ['ketoconazole', 'itraconazole', 'ritonavir']) &&
        isConfirmedOral(medication);
      const verifiedUsRegimen = region === 'USA' && namedOralInhibitor && isTwiceDaily;
      const avoidCombination = verifiedUsRegimen && apixabanDoseMg === 2.5;
      const reviewDoseReduction = verifiedUsRegimen && [5, 10].includes(apixabanDoseMg);
      let usDoseText = 'US label dose pathway not personalised: enter and verify the current apixaban dose and frequency. The label-defined interaction instruction applies to 5 mg or 10 mg twice daily (reduce by 50%) and 2.5 mg twice daily (avoid combination).';
      if (reviewDoseReduction) {
        usDoseText = `Entered apixaban regimen: ${anticoagulantDose} twice daily. The US label describes a 50% dose reduction with this strong dual inhibitor; this is a label rule for clinician verification, not an automatic change.`;
      } else if (avoidCombination) {
        usDoseText = 'Entered apixaban regimen: 2.5 mg twice daily. The US label advises avoiding the combination when the patient is already receiving 2.5 mg twice daily.';
      } else if (anticoagulantDose || anticoagulantFrequency) {
        usDoseText = `Entered dose/frequency (${anticoagulantDose || 'dose not supplied'}; ${anticoagulantFrequency || 'frequency not supplied'}) does not fully establish the labelled pathway. Verify the actual dose, frequency and systemic inhibitor exposure before interpreting the dosing criterion.`;
      }

      const confirmedEuSystemicInhibitor = region === 'EU' &&
        isConfirmedOral(medication) &&
        matchesAny(name, ['ketoconazole', 'itraconazole', 'voriconazole', 'posaconazole', 'ritonavir']);
      const euText = 'EU product information: concomitant systemic treatment with strong inhibitors of both CYP3A4 and P-gp is not recommended.';
      const evidence = region === 'USA' ? {
        ...source('USA', 'FDA Eliquis Prescribing Information', '2.6 and 7.1'),
        version: '2026-06',
        verificationStatus: 'primary_label_checked',
        url: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220073s001lbl.pdf#page=19'
      } : source(region, region === 'EU' ? 'EMA Eliquis Summary of Product Characteristics' : 'Current Indian apixaban product insert', region === 'EU' ? '4.4–4.5' : 'Drug interactions');
      if (confirmedEuSystemicInhibitor) {
        evidence.verificationStatus = 'primary_label_checked';
        evidence.url = 'https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf#page=11';
      }
      const alert = makeAlert(
        avoidCombination ? 'block' : 'high', 'Apixaban – strong dual P-gp/CYP3A4 inhibitor', name,
        `${name} may substantially increase apixaban exposure and bleeding risk. ${region === 'USA' ? usDoseText : region === 'EU' ? euText : 'India-specific dose instructions must be checked in the exact approved local insert; do not import US dose reductions.'}`,
        'High-priority prescriber/pharmacist review. Confirm current apixaban dose, frequency, indication and region-specific product information. This alert does not change the dose automatically.',
        'APIXABAN_STRONG_DUAL_INHIBITOR', evidence
      );
      if (avoidCombination) alert.labelDisposition = 'AVOID_COMBINATION';
      if (reviewDoseReduction) alert.labelDisposition = 'REVIEW_LABEL_DOSE_REDUCTION';
      if (confirmedEuSystemicInhibitor) alert.labelDisposition = 'NOT_RECOMMENDED';
      addAlert(alert);
    }

    // Rivaroxaban: strong combined inhibitors; clarithromycin exception handled above.
    if (isRivaroxaban && isStrongDualInhibitor && !isClarithromycin) {
      const confirmedEuSystemicInhibitor = region === 'EU' &&
        isConfirmedOral(medication) &&
        matchesAny(name, ['ketoconazole', 'itraconazole', 'voriconazole', 'posaconazole', 'ritonavir']);
      const evidence = source(region, region === 'USA' ? 'FDA Xarelto Prescribing Information' :
        region === 'EU' ? 'EMA Xarelto Summary of Product Characteristics' :
          'Indian rivaroxaban product information — not verified',
      region === 'USA' ? '7.2' : confirmedEuSystemicInhibitor ? '4.4–4.5, 20 mg presentation' : '4.5');
      if (confirmedEuSystemicInhibitor) {
        evidence.verificationStatus = 'primary_label_checked';
        evidence.url = 'https://www.ema.europa.eu/en/documents/product-information/xarelto-epar-product-information_en.pdf#page=59';
      }
      const alert = makeAlert(
        'high', 'Rivaroxaban – strong combined P-gp/CYP3A inhibitor', name,
        'Combined strong P-gp and CYP3A inhibition can increase rivaroxaban exposure and bleeding risk.',
        confirmedEuSystemicInhibitor
          ? 'The EU Xarelto SmPC advises against this systemic combination. Obtain prescriber review before use.'
          : 'Verify systemic route and the applicable regional product information with the prescriber.',
        'RIVAROXABAN_STRONG_DUAL_INHIBITOR', evidence
      );
      if (confirmedEuSystemicInhibitor) alert.labelDisposition = 'NOT_RECOMMENDED';
      addAlert(alert);
    }

    // Dabigatran: P-gp inhibitor handling is indication- and renal-specific.
    if (isDabigatran && isPgpInhibitor && !isClarithromycin) {
      const namedUsDoseAgents = matchesAny(name, ['dronedarone', 'ketoconazole']);
      let severity = 'warning';
      let labelContraindication = false;
      let detail = 'P-gp inhibition may increase dabigatran exposure. Review the exact inhibitor, indication, CrCl and local product information.';
      let recommendation = 'Check the selected regional dabigatran label. Do not apply a universal dose reduction to all P-gp inhibitors.';
      if (region === 'USA') {
        if (!isNvaf && !isVte) {
          severity = 'review';
          detail = 'US label recommendations are indication-specific. The NVAF renal/P-gp pathway and DVT/PE restrictions cannot be transferred to this indication.';
          recommendation = 'Do not display or apply an NVAF or VTE dose instruction. Obtain specialist review against the current US label for this indication.';
        } else if (isNvaf && hasValidCrcl && renalValue === 30) {
          severity = 'high';
          detail = 'US NVAF: CrCl is exactly 30 mL/min. Review the overlapping renal-range wording in the applicable FDA Pradaxa prescribing information.';
          recommendation = 'Confirm renal function, inhibitor identity, route and applicable label instructions with the prescriber. No automatic dose adjustment.';
        } else if (isNvaf && hasValidCrcl && renalValue < 30) {
          severity = 'high';
          detail = 'US label: concomitant P-gp inhibitors in patients with CrCl 15–30 mL/min are not recommended.';
          recommendation = 'Avoid the combination under the US label and obtain prescriber review.';
        } else if (hasValidCrcl && renalValue >= 30 && renalValue <= 50 && namedUsDoseAgents && isNvaf) {
          severity = 'high';
          detail = 'US NVAF label-specific pathway: with CrCl 30–50 mL/min, dronedarone or systemic ketoconazole has a specific 75 mg twice-daily/avoidance instruction. This pathway is only applicable to NVAF.';
          recommendation = 'Confirm NVAF indication, exact inhibitor, renal function and current FDA label conditions with the prescriber. Do not apply this instruction to VTE or other indications.';
        } else if (isVte && hasValidCrcl && renalValue < 50) {
          severity = 'high';
          detail = 'US DVT/PE label: avoid dabigatran with P-gp inhibitors when CrCl is below 50 mL/min.';
          recommendation = 'Avoid the combination under the US VTE label and obtain prescriber review.';
        }
      } else if (region === 'EU') {
        detail = 'EU product information identifies P-gp inhibition as clinically relevant. Strong P-gp inhibitor combinations such as systemic ketoconazole and dronedarone have specific avoid/contraindication instructions; amiodarone, quinidine and verapamil have separate dose guidance.';
        recommendation = 'Verify the exact inhibitor-specific SmPC instruction, renal function and indication. Do not apply the US 75 mg twice-daily rule to the EU label.';
        labelContraindication = matchesAny(name, ['dronedarone', 'ciclosporin', 'cyclosporine', 'itraconazole', 'systemic ketoconazole']) ||
          (matchesAny(name, ['ketoconazole']) && isConfirmedOral(medication));
        if (labelContraindication) {
          severity = 'block';
          detail = 'EU product information, section 4.3, lists this strong P-gp inhibitor combination as contraindicated.';
          recommendation = 'Obtain prescriber or pharmacist review. Do not substitute a reduced dabigatran dose for the contraindication.';
        }
      } else if (region === 'INDIA') {
        detail = 'P-gp inhibition may increase dabigatran exposure. The exact Indian brand insert and renal/indication-specific instructions must be confirmed.';
        recommendation = 'Review the current Indian dabigatran insert and Cockcroft–Gault CrCl with a prescriber/pharmacist. No US/EU dose instruction is imported.';
      }
      const evidence = source(region, region === 'USA' ? 'FDA Pradaxa Prescribing Information' : region === 'EU' ? 'EMA Pradaxa Summary of Product Characteristics' : 'Current Indian dabigatran product insert', region === 'USA' ? '7.1–7.2' : '4.3–4.5');
      if (labelContraindication) {
        evidence.version = '2026-10-28';
        evidence.verificationStatus = 'primary_label_checked';
        evidence.url = 'https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf#page=79';
      }
      const oralTacrolimus = region === 'EU' && name === 'tacrolimus' &&
        isConfirmedOral(medication);
      if (oralTacrolimus) {
        severity = 'high';
        detail = 'The EMA Pradaxa SmPC lists concomitant tacrolimus use as not recommended.';
        recommendation = 'Obtain prescriber review. The label provides no dose adjustment to manage this combination.';
        evidence.section = '4.5, Table 8';
        evidence.verificationStatus = 'primary_label_checked';
        evidence.url = 'https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf#page=84';
      }
      const alert = makeAlert(severity, 'Dabigatran – P-gp inhibitor interaction', name, detail, recommendation,
        'DABIGATRAN_PGP_INHIBITOR', evidence);
      if (labelContraindication) alert.labelDisposition = 'CONTRAINDICATED';
      if (oralTacrolimus) alert.labelDisposition = 'NOT_RECOMMENDED';
      addAlert(alert);
    }

    // Edoxaban: keep US NVAF, US VTE and EU pathways separate.
    if (isEdoxaban && isPgpInhibitor && !isClarithromycin) {
      const euDoseReduction = matchesAny(name, [
        'ciclosporin', 'cyclosporine', 'dronedarone', 'erythromycin', 'ketoconazole'
      ]);
      const usVteDoseCriterion = matchesAny(name, [
        'verapamil', 'quinidine', 'dronedarone', 'azithromycin',
        'erythromycin', 'itraconazole', 'ketoconazole'
      ]);
      let detail;
      let recommendation;
      let severity = 'warning';

      if (region === 'USA' && isVte && usVteDoseCriterion) {
        severity = 'high';
        detail = 'US SAVAYSA DVT/PE label pathway: the Hokusai VTE study used a 30 mg once-daily edoxaban regimen when specified P-gp inhibitor criteria were present. The named study medicines included verapamil, quinidine, and short-term azithromycin, clarithromycin, erythromycin, oral itraconazole or oral ketoconazole. Route and duration matter for some agents.';
        recommendation = 'High-priority prescriber/pharmacist review. Confirm DVT/PE indication, exact medicine, oral/systemic route where specified, duration, renal function and body weight against the current FDA label. This alert does not generate or apply a dose change.';
      } else if (region === 'USA' && isVte) {
        severity = 'review';
        detail = 'US SAVAYSA DVT/PE dose-reduction criteria include certain P-gp inhibitors. This medicine is not confidently mapped to the specific named study list in this rule.';
        recommendation = 'Manually verify the exact medicine, formulation, route and duration against the current FDA label. Do not assume that every P-gp inhibitor qualifies for the VTE dose-reduction criterion.';
      } else if (region === 'USA' && isNvaf) {
        detail = 'US SAVAYSA NVAF guidance differs from its DVT/PE pathway. The label describes no routine dose reduction solely for P-gp inhibitor use based on ENGAGE AF-TIMI 48 clinical experience; individual medicines and the full label still require review.';
        recommendation = 'Do not transfer the US DVT/PE P-gp dose-reduction pathway to NVAF. Verify the current FDA label, renal function and patient-specific factors. No automatic dose change is generated.';
      } else if (region === 'EU' && euDoseReduction) {
        severity = 'high';
        detail = 'EU Lixiana product information specifies the 30 mg once-daily dose criterion with concomitant ciclosporin, dronedarone, erythromycin or ketoconazole. This is one of several dose-reduction criteria and must be interpreted with the full SmPC.';
        recommendation = 'Flag for prescriber verification of the exact medicine and the full EU dose-reduction criteria. Do not implement an automatic dose change.';
      } else if (region === 'EU') {
        detail = 'EU Lixiana product information reports increased edoxaban concentrations with some P-gp inhibitors. Amiodarone, quinidine and verapamil do not require dose reduction under the SmPC; other inhibitors outside the named dose-reduction group need individual label review.';
        recommendation = 'Check the exact inhibitor against the current EU SmPC. Do not infer a 30 mg dose criterion for every P-gp inhibitor.';
      } else if (region === 'INDIA') {
        detail = 'P-gp inhibition may alter edoxaban exposure. The exact Indian product insert and indication-specific dose instructions have not been verified in this build.';
        recommendation = 'Review the current Indian edoxaban insert, CrCl, body weight, formulation and duration with a prescriber/pharmacist. Do not import EU or US dose instructions without local confirmation.';
      } else {
        severity = 'review';
        detail = 'The prescribing region or indication is insufficient to select a validated edoxaban P-gp interaction pathway.';
        recommendation = 'Select and verify the applicable regional product information and indication before interpreting this interaction. No dose change is generated.';
      }

      addAlert(makeAlert(severity, 'Edoxaban – P-gp inhibitor interaction', name, detail, recommendation,
        'EDOXABAN_PGP_INHIBITOR',
        source(region, region === 'USA' ? 'FDA Savaysa Prescribing Information' : region === 'EU' ? 'EMA Lixiana Summary of Product Characteristics' : 'Current Indian edoxaban product insert',
          region === 'USA' ? '2.1–2.2, 7.3 and 14.1–14.2' : region === 'EU' ? '4.2 and 4.5' : 'Drug interactions')));
    }

    // Inducers: distinguish each drug's transporter/metabolic substrate profile.
    if (isStrongDualInducer) {
      if (isApixaban || isRivaroxaban) {
        const localSource = region !== 'INDIA' || confirmedIndiaProduct
          ? pharmacodynamicProductSources[region]?.[noac]
          : null;
        const systemicOral = isConfirmedOral(medication);
        let disposition;
        let instruction = 'Verify systemic exposure, the exact regional product information and the treatment phase.';
        let section;
        let anchor;
        if (localSource) {
          if (region === 'USA') {
            section = isApixaban ? '7.2' : '7.3';
            anchor = isApixaban ? '#page=20' : '#section-7.3';
            disposition = 'AVOID_COMBINATION';
            instruction = 'The US label directs avoidance of concomitant combined P-gp and strong CYP3A induction.';
          } else if (isApixaban) {
            section = region === 'EU' ? '4.4–4.5' : '4.5';
            anchor = region === 'EU' ? '#page=10' : '#page=9';
            if (isNvaf || ['extendedvte', 'orthovtep', 'orthopaedicvteprophylaxis'].includes(indicationKey) || (region==='INDIA'&&indiaEliquisInducerPhase(indicationKey,phaseContext)==='EXTENDED')) {
              disposition = 'CAUTION_REVIEW_REQUIRED';
            }
            instruction = 'The applicable label advises caution for prevention of stroke/systemic embolism in NVAF, elective hip or knee VTE prophylaxis and prevention of recurrent DVT/PE. Apixaban should not be used for active DVT/PE treatment with a strong combined inducer. Verify the indication and phase.';
          } else {
            section = '4.5';
            anchor = region === 'EU' ? '#page=63' : '#page=8';
            disposition = 'AVOID_UNLESS_CLOSE_OBSERVATION';
            instruction = 'The applicable label advises avoiding concomitant strong CYP3A4 inducers unless the patient is closely observed for signs and symptoms of thrombosis.';
          }
        }
        const evidence = localSource ? {
          ...source(region, localSource[0], section),
          verificationStatus: 'primary_label_checked',
          url: localSource[2].split('#')[0] + anchor
        } : source(region, 'Exact applicable product information requires confirmation', 'Drug interactions');
        const alert = makeAlert(
          'high', `${anticoagulant} – strong P-gp/CYP inducer`, name,
          `${name} can reduce ${anticoagulant} exposure and may increase thromboembolic risk. ${instruction}`,
          'Obtain prescriber review of the complete regimen. Confirm systemic exposure and use a supervised plan for any change.',
          `${noac.toUpperCase()}_STRONG_DUAL_INDUCER`, evidence
        );
        if (systemicOral && disposition) alert.labelDisposition = disposition;
        addAlert(alert);
      } else if (isDabigatran) {
        addAlert(makeAlert(
          'high', 'Dabigatran – P-gp inducer', name,
          `${name} may reduce dabigatran exposure through P-gp induction and compromise anticoagulant effect. US and EU product information advise avoiding P-gp inducers.`,
          'Avoid the combination where required by the selected label; obtain prescriber review for an alternative. Do not increase dabigatran dose to compensate.',
          'DABIGATRAN_PGP_INDUCER',
          source(region, region === 'USA' ? 'FDA Pradaxa Prescribing Information' : region === 'EU' ? 'EMA Pradaxa Summary of Product Characteristics' : 'Current Indian dabigatran product insert', region === 'USA' ? '7.1' : region === 'EU' ? '4.5' : 'Drug interactions')
        ));
      } else if (isEdoxaban) {
        const rifamycin = matchesAny(name, ['rifampin', 'rifampicin']);
        const usAvoidance = region === 'USA' && rifamycin;
        const euCaution = region === 'EU';
        const evidence = usAvoidance ? {
          ...source('USA', 'FDA Savaysa Prescribing Information', '7.2'),
          verificationStatus: 'primary_label_checked',
          url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66'
        } : euCaution ? {
          ...source('EU', 'EMA Lixiana Summary of Product Characteristics', '4.5'),
          verificationStatus: 'primary_label_checked',
          url: 'https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=11'
        } : source(region, region === 'USA' ? 'FDA Savaysa Prescribing Information' : 'Indian edoxaban product information — not verified',
          region === 'USA' ? '7.2' : 'Drug interactions');
        const alert = makeAlert(
          rifamycin ? 'high' : 'warning', rifamycin ? 'Edoxaban – rifampicin interaction' : 'Edoxaban – possible P-gp inducer interaction', name,
          rifamycin
            ? 'Rifampicin induces P-gp and can reduce edoxaban exposure.'
            : `${name} may induce P-gp and reduce edoxaban exposure.`,
          usAvoidance ? 'The FDA label advises avoiding concomitant rifampin. Obtain prescriber review.' :
            euCaution ? 'The EMA Lixiana SmPC advises caution with P-gp inducers. Verify the current regimen and document prescriber review and follow-up.' :
              'Obtain prescriber review against the exact regional product information before relying on a regimen.',
          'EDOXABAN_PGP_INDUCER', evidence
        );
        if (usAvoidance) alert.labelDisposition = 'AVOID_COMBINATION';
        if (euCaution) alert.labelDisposition = 'CAUTION_REVIEW_REQUIRED';
        addAlert(alert);
      }
    }

    // Rivaroxaban + moderate P-gp / CYP3A inhibitors with renal impairment.
    if (isRivaroxaban && isErythromycin && region === 'USA' &&
      (!hasValidCrcl || (renalValue >= 15 && renalValue < 80))) {
      const oralExposureConfirmed = isConfirmedOral(medication);
      const evidence = {
        ...source('USA', 'FDA Xarelto Prescribing Information', '7.2'),
        verificationStatus: 'primary_label_checked',
        url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610#section-7.2'
      };
      const alert = makeAlert(
        'high', 'Rivaroxaban – erythromycin renal interaction review', name,
        'US labeling advises against concomitant systemic erythromycin when CrCl is at least 15 and below 80 mL/min unless the expected benefit justifies the risk.',
        'Confirm current Cockcroft–Gault CrCl and systemic exposure. Obtain prescriber benefit–risk review before using the combination.',
        'RIVAROXABAN_MODERATE_INHIBITOR_RENAL', evidence
      );
      if (hasValidCrcl && oralExposureConfirmed) alert.labelDisposition = 'AVOID_UNLESS_BENEFIT_JUSTIFIES_RISK';
      addAlert(alert);
    }

    if (isRivaroxaban && region === 'EU' && (isErythromycin || matchesAny(name, ['fluconazole']))) {
      addAlert(makeAlert(
        'review', 'Xarelto – context-dependent exposure increase', name,
        isErythromycin
          ? 'The EMA product information describes increased rivaroxaban exposure with systemic erythromycin, with an additive effect in renal impairment.'
          : 'The EMA product information describes increased rivaroxaban exposure with systemic fluconazole and identifies potential significance in high-risk patients.',
        'Confirm route, renal function and overall bleeding risk against the current SmPC. No automatic dose change is selected.',
        isErythromycin ? 'EU_XARELTO_ERYTHROMYCIN_EXPOSURE_REVIEW' : 'EU_XARELTO_FLUCONAZOLE_EXPOSURE_REVIEW',
        {
          ...source('EU', 'EMA Xarelto Summary of Product Characteristics', '4.4–4.5'),
          version: '22 September 2026',
          verificationStatus: 'primary_label_checked',
          url: 'https://www.ema.europa.eu/en/documents/product-information/xarelto-epar-product-information_en.pdf#page=62'
        }
      ));
    }

    const pharmacodynamicMatches = pharmacodynamicRules.filter(rule =>
      classes[rule.group] || (rule.category && rule.category === category));

    // A confirmed Indian product with co-medication needs a positive
    // ingredient-level disposition. General recognition is insufficient.
    const confirmedOral = isConfirmedOral(medication);
    if(region==='INDIA'&&isRivaroxaban&&indiaProduct?.profile==='BAYER_XARELTO_INDIA'&&isNvaf){
      const signal=bayerSignal(name,confirmedOral&&ingredientKey!=='enoxaparin'?'SYSTEMIC':'UNKNOWN',hasValidCrcl?renalValue:null);
      const pi=BAYER_XARELTO_SOURCES.therapeutic;
      if(signal)addAlert(makeAlert(signal.severity,'Bayer India 15/20 mg • verify exact pack',name,signal.finding,
        signal.management??'Verify route, formulation and exposure before interpreting the evidence.',
        'IN_BAYER89_'+signal.code,{...source('INDIA','Bayer Xarelto India 15/20 mg','4.4–4.5 p. 1'),version:pi.revision,sha256:pi.sha256,verificationStatus:'independent_review_pending'}));
    }
    const labelProduct = isApixaban ? 'ELIQUIS' : isRivaroxaban ? 'XARELTO' : isEdoxaban ? 'LIXIANA' : isDabigatran ? 'PRADAXA' : '';
    const pair = getScreenedOralPair(`${region}_${labelProduct}`, name, medication?.route, medication?.routeConfirmed);
    if (pair) {
      const brand = { ELIQUIS: 'Eliquis', XARELTO: 'Xarelto', LIXIANA: 'Lixiana', PRADAXA: 'Pradaxa' }[labelProduct];
      addAlert(makeAlert('info', `${brand} label coadministration evidence`, name,
        pair.explanation ?? (labelProduct === 'XARELTO' && name === 'ranitidine'
          ? 'The U.S. prescribing information reports no change in rivaroxaban exposure with the studied oral ranitidine pair. Verify local authorization and availability of the actual ranitidine product.'
          : labelProduct === 'PRADAXA' && name === 'ranitidine'
          ? 'The supplied EMA SmPC reports no clinically relevant effect of ranitidine on the extent of dabigatran absorption. Verify current local ranitidine authorisation and availability; this is not a recommendation to initiate ranitidine.'
          : labelProduct === 'PRADAXA'
          ? 'The supplied EMA SmPC reports approximately 30% lower dabigatran AUC with pantoprazole; concomitant PPI treatment in trials did not appear to reduce efficacy.'
          : `The label does not specify a dose modification for ${noac} due to this medicine alone.`),
        'Confirm the exact medicine, indication and monitoring. Pairwise evidence does not establish the safety of the entire regimen.',
        `${labelProduct}_LABEL_STUDIED_CO_MEDICINE`, {
          ...source(region, pair.document, pair.section), version: pair.version ?? null,
          url: pair.url, verificationStatus: 'primary_label_checked'
        }));
    }
    const productLabel = isApixaban ? {
      medicines: ['atenolol', 'famotidine'],
      document: 'Pfizer India Eliquis PI', version: 'April 2025', section: '4.5, p. 10',
      url: 'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=10'
    } : {
      medicines: ['digoxin', 'atorvastatin', 'omeprazole'],
      document: 'Abbott Rivaxa PI', version: 'Version 5.0, 30 May 2024', section: '4.5, p. 8',
      url: 'https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf#page=8'
    };
    // Indian product label, section 4.5, pp. 9–10. No clearance of increased exposure.
    if (confirmedIndiaProduct && isApixaban && matchesAny(name, ['amiodarone', 'diltiazem', 'fluconazole', 'naproxen', 'quinidine', 'verapamil'])) {
      addAlert(makeAlert('review', 'Eliquis India: exposure and regimen review', name,
        'The supplied Indian label lists this agent among medicines that may increase exposure without requiring routine dose adjustment solely for this mechanism.',
        'Verify route, bleeding risk, renal and hepatic status and all other medicines. No automatic dose change; clinician review required.',
        'INDIA_ELIQUIS_NON_DUAL_STRONG_INHIBITOR_REVIEW', {...source('INDIA', productLabel.document, '4.5, pp. 9–10'),version:productLabel.version,url:productLabel.url.replace('#page=10','#page=9'),verificationStatus:'primary_label_checked'}));
    }
    if (region === 'INDIA' && matchesAny(name, ['acenocoumarol', 'acenocumarol', 'nicoumalone'])) {
      addAlert(makeAlert('high','Indian VKA overlap requires review',name,
        'Acenocoumarol is a vitamin K antagonist. Concurrent anticoagulation can increase bleeding risk; a planned conversion requires a verified protocol.',
        'Reconcile the actual VKA and transition with the prescriber. Do not substitute warfarin timing or generate a VKA regimen.',
        'INDIA_ACENOCOUMAROL_OVERLAP',literatureSource('INDIA','Right selection of oral anticoagulation for stroke prevention in atrial fibrillation','indian_expert_review','Table 1, p. 166','2022-08-16','DOI 10.18231/j.ijpp.2022.029')));
    }
    if (confirmedIndiaProduct && isApixaban && matchesAny(name, ['dipyridamole','abciximab','eptifibatide','tirofiban','dextran','sulfinpyrazone','alteplase','tenecteplase','reteplase','streptokinase','urokinase'])) {
      addAlert(makeAlert('high','Eliquis India: additive bleeding risk',name,
        'The supplied Indian label advises against coadministration with these classes of platelet aggregation inhibitors or thrombolytic agents due to bleeding risk.',
        'Obtain prompt prescriber review, including procedural or emergency context. No automatic dose change or reversal instruction.',
        'INDIA_ELIQUIS_OTHER_HAEMOSTASIS_AGENT',{...source('INDIA',productLabel.document,'4.5, p. 10'),version:productLabel.version,url:productLabel.url,verificationStatus:'primary_label_checked'}));
    }
    if (confirmedIndiaProduct && isRivaroxaban && matchesAny(name, ['midazolam'])) {
      addAlert(makeAlert('review','Rivaxa India: midazolam coadministration evidence',name,
        'The supplied Rivaxa label reports no clinically significant pharmacokinetic or pharmacodynamic interaction in the studied coadministration.',
        'Verify route and any sedation or procedural anticoagulation requirements. This observation does not clear the entire regimen.',
        'INDIA_RIVAXA_MIDAZOLAM_REVIEW',{...source('INDIA',productLabel.document,'4.5, p. 8'),version:productLabel.version,url:productLabel.url,verificationStatus:'primary_label_checked'}));
    }
    const avoidConfirmed=confirmedIndiaProduct&&(confirmedOral||indiaSystemicDualInhibitor(ingredientKey,medication?.route,medication?.routeConfirmed))&&matchesAny(name,[
      'ketoconazole','itraconazole','voriconazole','posaconazole','ritonavir'
    ]);
    const productSpecificScreened = confirmedIndiaProduct && confirmedOral && matchesAny(name, productLabel.medicines);
    if (avoidConfirmed) {
      const inhibitor=makeAlert('block', 'Systemic dual inhibitor not recommended by the confirmed Indian label', name,
        'Strong inhibition of both P-gp and CYP3A4 may increase anticoagulant exposure and bleeding.',
        'The product label advises against coadministration. Obtain prescriber or pharmacist review of the regimen.',
        'INDIA_LABEL_SYSTEMIC_DUAL_INHIBITOR_AVOID', {
          ...source('INDIA', productLabel.document, '4.4–4.5'),
          version: productLabel.version, url: productLabel.url.replace(/#page=\d+$/, isApixaban ? '#page=9' : '#page=7'),
          verificationStatus: 'primary_label_checked'
        });
      inhibitor.labelDisposition='AVOID_COMBINATION';
      addAlert(inhibitor);
    }
    // Rivaxa PI v5, 30 May 2024, section 4.5, p. 7. These are
    // product-specific hold dispositions, not dose reductions or prescriptions.
    if (confirmedIndiaProduct && isRivaroxaban && matchesAny(name, ['dronedarone', 'fluconazole'])) {
      const avoid = matchesAny(name, ['dronedarone']);
      const evidence = {...source('INDIA', productLabel.document, '4.5, p. 7'),
        version: productLabel.version, url: productLabel.url.replace('#page=8', '#page=7'),
        verificationStatus: 'primary_label_checked'};
      const alert = makeAlert(avoid && confirmedOral ? 'block' : 'review',
        avoid ? 'Rivaxa India: dronedarone avoidance' : 'Rivaxa India: fluconazole exposure review', name,
        avoid ? 'The Rivaxa insert advises avoiding coadministration with dronedarone because clinical data are limited.'
          : 'The Rivaxa insert identifies a moderate exposure increase with systemic fluconazole which may be important in high-risk patients.',
        avoid ? 'Verify systemic exposure and obtain prescriber review of an alternative. Do not compensate by reducing the rivaroxaban dose.'
          : 'Confirm exposure, renal function, bleeding risk and the complete regimen. No automatic dose adjustment is selected.',
        avoid ? 'INDIA_RIVAXA_DRONEDARONE_AVOID' : 'INDIA_RIVAXA_FLUCONAZOLE_REVIEW', evidence);
      if (confirmedOral && avoid) alert.labelDisposition = 'AVOID_COMBINATION';
      addAlert(alert);
    }
    if (confirmedIndiaProduct && isRivaroxaban && isErythromycin) {
      addAlert(makeAlert('review', 'Rivaxa and erythromycin require renal and bleeding-risk review', name,
        'The Indian Rivaxa PI describes an additive effect on rivaroxaban exposure with renal impairment.',
        'Confirm systemic exposure and renal function and assess bleeding risk. No dose change is selected.',
        'INDIA_RIVAXA_ERYTHROMYCIN_RENAL_REVIEW', {
          ...source('INDIA', productLabel.document, '4.5, p. 7'),
          version: productLabel.version, url: productLabel.url.replace('#page=8', '#page=7'), verificationStatus: 'primary_label_checked'
        }));
    }
    if (productSpecificScreened) {
      addAlert(makeAlert('info', 'Product label interaction evidence', name,
        'The confirmed Indian label reports no clinically significant interaction in the studied coadministration.',
        'Verify the regimen and monitor clinically. This evidence does not exclude risks from other medicines or combinations.',
        'INDIA_LABEL_SCREENED_CO_MEDICINE', {
          ...source('INDIA', productLabel.document, productLabel.section),
          version: productLabel.version, url: productLabel.url, verificationStatus: 'primary_label_checked'
        }));
    } else if (confirmedIndiaProduct && !screenedIndiaClarithromycin) {
      markCoverageIncomplete('INDIA_PRODUCT_MEDICINE_REVIEW_REQUIRED');
      if(!avoidConfirmed)addAlert(makeAlert('review', 'Indian product interaction requires review', name,
        'This medicine and route have no cleared interaction disposition for the confirmed Indian product.',
        'Confirm the exact medicine, route and product label; resolve the interaction review before relying on a dose candidate.',
        'INDIA_PRODUCT_MEDICINE_REVIEW_REQUIRED'));
    }

    // A class membership alone is not a disposition for the selected NOAC.
    // Category-only matches retain their warning without clearing the ingredient.
    const hasSpecificDisposition = alertEvents > initialAlertEvents ||
      pharmacodynamicMatches.some(rule => classes[rule.group]);
    for (const rule of pharmacodynamicMatches) {
      const literatureOrFallback = ['antiplatelet', 'nsaid'].includes(rule.evidence)
        ? bleedingEvidence(region, rule.evidence)
        : [source(region, 'NOAC product information', rule.evidence)];
      const label = region !== 'INDIA' || confirmedIndiaProduct ? pharmacodynamicProductSources[region]?.[noac] : null;
      const evidence = label ? [
        { ...source(region, label[0], label[1]), url: label[2], verificationStatus: 'primary_label_checked' },
        ...literatureOrFallback
      ] : literatureOrFallback;
      addAlert(makeAlert(rule.severity, rule.title, name, rule.explanation, rule.action, rule.code, region==='INDIA'&&classes[rule.group] ? [...evidence,...indiaBleedingStudy92(indicationKey,rule.group)] : evidence));
    }
    if (!hasSpecificDisposition) {
      markCoverageIncomplete('MEDICINE_NOT_CLASSIFIED');
      addAlert(makeAlert(
        'review', 'Medicine not classified by the curated DDI rules', name,
        'The available information does not establish an executable interaction disposition for this medicine and selected anticoagulant. A possible mechanism or category does not resolve the assessment.',
        'Check the medicine in an up-to-date interaction database and the selected NOAC product information; document the clinical review.',
        'MEDICINE_NOT_CLASSIFIED'
      ));
    }
    if (region==='INDIA' && !productSpecificScreened && !screenedIndiaClarithromycin) {
      const support=indiaDdiEvidence94({drug:noac,ingredient:ingredientKey,route:medication?.route,
        confirmed:medication?.routeConfirmed,indication:indicationKey});
      if(support){
        // The two narrow label-factor comparisons already have a held product
        // alert. Attach corroboration there; do not create a new clinical rule.
        const existingCode=noac==='dabigatran'&&ingredientKey==='verapamil'?'INDIA_AFOGATRAN_EXPOSURE_REVIEW_REFERENCE':
          noac==='edoxaban'&&['ciclosporin','dronedarone','erythromycin','ketoconazole'].includes(ingredientKey)?'INDIA_SUPEXA_REDUCTION_REVIEW_REFERENCE':null;
        const existing=existingCode?seen.get([normalize(name),existingCode].join('|')):null;
        if(existing){
          const corroboration={...support.evidence,note:support.detail+' '+support.action,supportingEvidenceDisposition:support.kind};
          if(!existing.evidenceRefs.some(e=>e.sourceId===corroboration.sourceId))existing.evidenceRefs.push(corroboration);
        }else{
          // Add corroborating Indian primary documents to the existing review,
          // never to the executable disposition. Keep all coverage gaps and alerts.
          const studiedPair=reconciliationConfirmed&&!identityConflict&&!malformedIdentity&&!malformedRoute&&ingredientsVerified
            ?dabigatranStudiedPairEvidence({drug:noac,ingredient:ingredientKey,medication,indication:indicationKey}):null;
          const a=makeAlert('review',studiedPair?'Indian PI studied pair — clinical review required':'Ingredient-level supporting interaction evidence',name,
            studiedPair?.detail??support.detail,studiedPair?.action??support.action,support.code,
            studiedPair?[...studiedPair.evidence,support.evidence]:support.evidence);
          a.supportingEvidenceDisposition=support.kind;
          addAlert(a);
        }
      }
    }
    });
  });

  // Combined review of existing findings, not a numerical risk estimate or dose rule.
  if (region === 'INDIA') {
    const relevant = alerts.filter(a => normalize(a.medicine || '') && normalize(a.medicine || '') !== noac && severityRank(a.severity) > 0 && a.evidenceRefs?.length);
    if (new Set(relevant.map(a => normalize(a.medicine))).size >= 2) {
      addAlert(makeAlert('review', 'Combined medicine interaction review', anticoagulant,
        'Multiple distinct medicines have existing non-informational findings; individual dispositions do not establish combined regimen safety.',
        'Review all original alerts, renal function, bleeding risk and current product together. Do not combine dose reductions or infer a net exposure effect.',
        'INDIA_COMBINED_INTERACTION_REVIEW', relevant.flatMap(a => a.evidenceRefs)));
    }
  }

  return {
    checkedAnticoagulant: anticoagulant,
    regulatoryRegion: region,
    indication: indication || 'Not supplied',
    indicationScope: isNvaf ? 'NVAF' : isVte ? 'VTE' : indicationKey ? 'OTHER_OR_UNMAPPED' : 'NOT_SUPPLIED',
    crcl: hasValidCrcl ? renalValue : null,
    alerts,
    alertCount: alerts.length,
    ...(region==='INDIA'?{managementReview:buildIndiaDdiManagement106({drug:noac,profile:indiaProduct?.profile,scope:isNvaf?'NVAF':isVte?'VTE':'OTHER',crcl:renalValue,entries:managementEntries,alerts,coverageIssues})}:{}),
    screeningStatus: coverageIssues.length ? 'INCOMPLETE' : 'COMPLETED',
    screeningCompleted: coverageIssues.length === 0,
    coverageIncomplete: coverageIssues.length > 0,
    coverageIssues,
    ruleVersion: region==='INDIA'?DDI_RULE_VERSION+'-IN94':DDI_RULE_VERSION,
    evidencePolicy: 'Evidence references retain region, named document, section and verification status. Generic references are suppressed only when a more specific source for the same region is available. Null version/date means not verified in this build.',
    reviewStatus: alerts.length ? 'Clinical review required' : 'No configured interaction match',
    disclaimer: 'Curated, region-aware rule-based screening only. It is not a complete interaction database and does not establish safety when no specific interaction is detected. RxNorm-selected products are screened by verified active ingredients; unresolved products require manual review. Manually entered medicines use curated name matching. Concomitant medicine dose, route, frequency and duration are retained as context, but dose-dependent concomitant-drug rules are not implemented unless explicitly supported by a curated rule. The US apixaban strong dual-inhibitor label pathway uses the supplied apixaban dose/frequency only to tailor the review message. Verify all medicines, doses, routes, indication, renal function, current local product information and an up-to-date interaction resource. Screening does not change a prescription. The dose panel can reflect a label-supported adjustment after the required checks. A clinician must review and authorize the plan.'
  };
}


/**
 * UI adapter: merge general DDI alerts with drug-specific regional-rule
 * flags so the same medicine/mechanism is not shown twice. Pass arrays only;
 * both original alert objects and all evidence are retained in `sources`.
 */
export function mergeNoacAlerts(interactionAlerts = [], regionalRuleFlags = [], medications = []) {
  const output = [];
  const index = new Map();
  const displaySeverity = value => {
    const normalized = String(value || '').trim().toLowerCase();
    if (['block', 'critical', 'high'].includes(normalized)) return 'high';
    if (['warning', 'review'].includes(normalized)) return 'warning';
    return 'review';
  };
  const classify = item => {
    const raw = `${item?.code || ''} ${item?.title || ''} ${item?.message || ''}`.toLowerCase();
    if (/induc|rifamp|carbamaz|phenytoin/.test(raw)) return 'induction';
    if (/pgp|p-gp|cyp3a|ketoconazole|clarithromycin|dronedarone|inhibitor/.test(raw)) return 'inhibition';
    if (/antiplatelet|nsaid|bleed|hemorrhag/.test(raw)) return 'bleeding';
    if (/renal|creatinine|crcl/.test(raw)) return 'renal';
    return String(item?.code || item?.title || item?.message || 'other').toLowerCase().replace(/[^a-z0-9]/g, '');
  };
  const evidenceKey = reference => reference?.sourceId || [
    reference?.region,
    reference?.documentTitle || reference?.document,
    reference?.section
  ].join('|');
  const uniqueRefs = list => {
    const seen = new Set();
    const refs = (Array.isArray(list) ? list : []).filter(Boolean).filter(reference => {
      const key = evidenceKey(reference);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    // A broad placeholder such as "NOAC product information" adds no traceability
    // when a named regulator document for the same region is already available.
    const hasSpecificByRegion = new Set(refs.filter(reference => {
      const title = String(reference.documentTitle || reference.document || '').trim();
      return title && !/^(noac|regional|local)?\s*(product information|label|drug interactions?)$/i.test(title);
    }).map(reference => String(reference.region || '').toUpperCase()));
    return refs.filter(reference => {
      const title = String(reference.documentTitle || reference.document || '').trim();
      const isGeneric = !title || /^(noac|regional|local)?\s*(product information|label|drug interactions?)$/i.test(title);
      return !(isGeneric && hasSpecificByRegion.has(String(reference.region || '').toUpperCase()));
    });
  };
  const add = (item, origin) => {
    const listedMeds = Array.isArray(medications) ? medications : [];
    const fallbackMedicine = listedMeds.length === 1 ? listedMeds[0]?.name : '';
    const medicine = normalize(item?.medicine || item?.drug || item?.name || item?.matchedMedicine || fallbackMedicine || '');
    const domain = classify(item);
    const key = `${medicine}|${domain}`;
    const existingIndex = index.get(key);
    const refs = [item?.evidence, ...(Array.isArray(item?.evidenceRefs) ? item.evidenceRefs : [])].filter(Boolean);
    const clinicalSeverity = severityRank(item?.severity) > severityRank(item?.clinicalSeverity)
      ? String(item.severity).toUpperCase()
      : String(item?.clinicalSeverity || item?.severity || 'REVIEW').toUpperCase();
    const normalized = {
      ...item,
      title: item?.title || item?.code || 'Clinical interaction review',
      explanation: item?.explanation || item?.message || '',
      action: item?.action || item?.recommendation || '',
      // Preserve the original rule severity for audit, while exposing a
      // consistent UI severity where BLOCK/CRITICAL map to HIGH PRIORITY.
      clinicalSeverity,
      severity: displaySeverity(clinicalSeverity),
      evidenceRefs: uniqueRefs(refs),
      sources: [{ origin, original: item }]
    };
    if (existingIndex === undefined) {
      index.set(key, output.length);
      output.push(normalized);
    } else {
      const existing = output[existingIndex];
      existing.sources.push({ origin, original: item });
      if (severityRank(normalized.clinicalSeverity) > severityRank(existing.clinicalSeverity)) {
        existing.clinicalSeverity = normalized.clinicalSeverity;
        existing.severity = displaySeverity(normalized.clinicalSeverity);
        existing.title = normalized.title;
        existing.explanation = normalized.explanation;
        existing.action = normalized.action;
        existing.code = normalized.code;
        existing.evidence = normalized.evidenceRefs[0] || null;
      }
      existing.evidenceRefs = uniqueRefs([...(existing.evidenceRefs || []), ...refs]);
      // Preserve both original rule payloads for traceability.
    }
  };
  (Array.isArray(interactionAlerts) ? interactionAlerts : []).forEach(item => add(item, 'general_ddi'));
  (Array.isArray(regionalRuleFlags) ? regionalRuleFlags : []).forEach(item => add(item, 'regional_drug_rules'));
  return output;
}
