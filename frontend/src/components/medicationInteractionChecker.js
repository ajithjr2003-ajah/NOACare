// NOACare DDI screening engine v2.2.0
// Curated, region-aware screening for apixaban, dabigatran, edoxaban and rivaroxaban.
// Screening aid only: not a complete interaction database and never prescribes,
// discontinues or changes a dose. Verify current local product information.

const normalize = (value = '') => String(value)
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]/g, '');

const matchesAny = (name, aliases) => {
  const value = normalize(name);
  return aliases.some(alias => value.includes(normalize(alias)));
};

const DRUG_GROUPS = {
  strongDualInhibitors: [
    'ketoconazole', 'itraconazole', 'posaconazole', 'voriconazole',
    'ritonavir', 'cobicistat'
  ],
  strongDualInducers: [
    'rifampin', 'rifampicin', 'carbamazepine', 'phenytoin',
    'phenobarbital', 'phenobarbitone', "st john's wort", 'hypericum perforatum'
  ],
  pgpInhibitors: [
    'dronedarone', 'verapamil', 'amiodarone', 'quinidine', 'clarithromycin',
    'erythromycin', 'cyclosporine', 'ciclosporin', 'ketoconazole',
    'itraconazole', 'posaconazole', 'tacrolimus', 'ticagrelor'
  ],
  antiplatelets: [
    'aspirin', 'acetylsalicylic acid', 'clopidogrel', 'prasugrel',
    'ticagrelor', 'ticlopidine', 'dipyridamole'
  ],
  nsaids: [
    'ibuprofen', 'naproxen', 'diclofenac', 'indomethacin', 'ketorolac',
    'meloxicam', 'piroxicam', 'celecoxib', 'etoricoxib', 'aceclofenac',
    'mefenamic acid'
  ],
  ssriSnri: [
    'sertraline', 'fluoxetine', 'paroxetine', 'citalopram', 'escitalopram',
    'fluvoxamine', 'venlafaxine', 'duloxetine', 'desvenlafaxine'
  ],
  anticoagulants: [
    'warfarin', 'dabigatran', 'apixaban', 'rivaroxaban', 'edoxaban',
    'heparin', 'enoxaparin', 'dalteparin', 'fondaparinux'
  ]
};

const regionLabel = value => {
  const region = String(value || '').trim().toUpperCase();
  if (['US', 'USA', 'UNITED STATES'].includes(region)) return 'USA';
  if (['EU', 'EEA', 'EUROPE', 'EUROPEAN UNION'].includes(region)) return 'EU';
  if (['IN', 'INDIA'].includes(region)) return 'INDIA';
  return 'UNSPECIFIED';
};

const makeAlert = (severity, title, medicine, explanation, action, code, source) => ({
  severity, title, medicine, explanation, action, code,
  evidence: source || null
});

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

const NOAC_NAMES = ['apixaban', 'dabigatran', 'edoxaban', 'rivaroxaban'];

export function analyzeNoacInteractions({
  anticoagulant = 'None',
  medications = [],
  crcl = null,
  indication = '',
  regulatoryRegion = '',
  anticoagulantDose = '',
  anticoagulantFrequency = ''
} = {}) {
  const alerts = [];
  const seen = new Map();
  const region = regionLabel(regulatoryRegion);
  const noac = normalize(anticoagulant);
  const isApixaban = noac === 'apixaban';
  const isDabigatran = noac === 'dabigatran';
  const isEdoxaban = noac === 'edoxaban';
  const isRivaroxaban = noac === 'rivaroxaban';
  const hasNoac = NOAC_NAMES.includes(noac);
  const indicationKey = normalize(indication);
  const isNvaf = ['nvaf', 'af', 'atrialfibrillation', 'nonvalvularaf'].includes(indicationKey);
  const isVte = ['dvt', 'pe', 'vte', 'dvtpe'].includes(indicationKey);
  const renalValue = Number(crcl);
  const hasValidCrcl = crcl !== null && crcl !== '' && Number.isFinite(renalValue) && renalValue > 0;
  const normalizedMeds = Array.isArray(medications) ? medications : [];

  const addAlert = alert => {
    const medicineKey = normalize(alert.medicine || '');
    // Collapse repeated rules for the same medicine and rule code. Preserve
    // every distinct evidence item rather than discarding its provenance.
    const key = [medicineKey, alert.code || normalize(alert.title)].join('|');
    const existing = seen.get(key);
    const evidenceItems = [alert.evidence, ...(alert.evidenceRefs || [])].filter(Boolean);
    if (!existing) {
      const normalizedAlert = {
        ...alert,
        ruleVersion: '2.2.0',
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
    existing.evidenceRefs = unique;
    existing.evidence = unique[0] || null;
  };

  if (!hasNoac) {
    return {
      checkedAnticoagulant: anticoagulant,
      regulatoryRegion: region,
      alerts: [], alertCount: 0,
      reviewStatus: 'NOAC not selected',
      disclaimer: 'Select apixaban, dabigatran, edoxaban or rivaroxaban. This is a limited screening aid, not a complete interaction database.'
    };
  }

  if (region === 'UNSPECIFIED') {
    addAlert(makeAlert(
      'warning', 'Prescribing region not selected', anticoagulant,
      'Interaction management differs between approved product information in India, the USA and the EU.',
      'Select the applicable region before interpreting region-specific interaction advice.',
      'REGION_NOT_SELECTED'
    ));
  }

  if (!hasValidCrcl) {
    addAlert(makeAlert(
      'warning', 'Renal function unavailable for interaction review', anticoagulant,
      'Renal function can materially alter NOAC exposure and interaction management, particularly for dabigatran.',
      'Enter a valid Cockcroft–Gault CrCl. Do not substitute eGFR when the product information specifies CrCl.',
      'CRCL_MISSING'
    ));
  }

  if (region === 'INDIA') {
    addAlert(makeAlert(
      'review', 'Verify the current Indian product information', anticoagulant,
      'The engine applies established interaction mechanisms and the curated evidence below, but India-specific approved inserts can differ by manufacturer and product. A complete current Indian insert for every NOAC interaction has not been independently validated in this build.',
      'Confirm the exact marketed brand/manufacturer insert and its interaction section before making a clinical decision. Do not import a US or EU dose instruction automatically.',
      'INDIA_LABEL_CONFIRMATION_REQUIRED',
      source('INDIA', 'Current brand-specific Indian package insert / CDSCO-approved product information', 'Drug interactions', 'Local label confirmation required; no automatic dose changes.')
    ));
  }

  normalizedMeds.forEach(medication => {
    const displayName = String(medication?.name || '').trim();
    if (!displayName) return;

    const isRxNormMedicine = medication?.source === 'RxNorm' || Boolean(medication?.rxnormId);
    const ingredientNames = Array.isArray(medication?.ingredients)
      ? medication.ingredients.map(item => String(item?.name || '').trim()).filter(Boolean)
      : [];
    const ingredientsVerified =
      medication?.ingredientResolutionStatus === 'resolved' &&
      ingredientNames.length > 0;

    // An RxNorm-selected product with unresolved ingredients must not be
    // treated as interaction-free or screened by guessing from its product label.
    if (isRxNormMedicine && !ingredientsVerified) {
      addAlert(makeAlert(
        'review',
        'Active ingredient could not be verified',
        displayName,
        'NOACare has an RxNorm product identifier, but the active ingredient could not be reliably resolved. Ingredient-level interaction screening is therefore incomplete.',
        'Manually verify the active ingredient and formulation against the package/medication record or an authoritative drug reference. Do not interpret the absence of a specific interaction alert as evidence of safety.',
        'RXNORM_INGREDIENT_UNRESOLVED'
      ));
      return;
    }

    // Verified RxNorm products are screened ingredient-by-ingredient.
    // Manually entered medicines retain the curated name-based fallback.
    const screeningNames = isRxNormMedicine ? ingredientNames : [displayName];
    screeningNames.forEach(name => {
      const category = normalize(medication.category || '');
    const isStrongDualInhibitor = matchesAny(name, DRUG_GROUPS.strongDualInhibitors);
    const isStrongDualInducer = matchesAny(name, DRUG_GROUPS.strongDualInducers);
    const isPgpInhibitor = matchesAny(name, DRUG_GROUPS.pgpInhibitors);
    const isAntiplatelet = category === 'antiplatelet' || matchesAny(name, DRUG_GROUPS.antiplatelets);
    const isNSAID = category === 'nsaid' || matchesAny(name, DRUG_GROUPS.nsaids);
    const isOtherAnticoagulant = category === 'anticoagulant' || matchesAny(name, DRUG_GROUPS.anticoagulants);
    const isSSRISNRI = matchesAny(name, DRUG_GROUPS.ssriSnri);
    const isClarithromycin = normalize(name).includes('clarithromycin');
    const isErythromycin = normalize(name).includes('erythromycin');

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
          source(region, region === 'EU' ? 'EMA Xarelto Summary of Product Characteristics' : 'Indian Rivaxa product information supplied for NOACare', region === 'EU' ? '4.5' : '4.5')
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
        addAlert(makeAlert(
          'review', 'Clarithromycin – edoxaban P-gp interaction review', name,
          'Clarithromycin can increase edoxaban exposure. The EU product information reports increased AUC and Cmax, but clarithromycin is not among the four named EU agents requiring the 30 mg dose criterion. US NVAF label guidance does not recommend routine dose reduction for P-gp inhibitors.',
          'Check indication, region, renal function, weight and exact label. Do not automatically reduce edoxaban for clarithromycin alone.',
          'EDOXABAN_CLARITHROMYCIN_REVIEW',
          source(region, region === 'EU' ? 'EMA Lixiana Summary of Product Characteristics' : region === 'USA' ? 'FDA Savaysa Prescribing Information' : 'Indian edoxaban product information', region === 'EU' ? '4.2 and 4.5' : '7.3')
        ));
      }
    }

    // Apixaban: combined strong P-gp/CYP3A4 inhibitors.
    // US label dose pathway is only described when the entered apixaban
    // dose AND frequency match a label-defined twice-daily regimen.
    if (isApixaban && isStrongDualInhibitor && !isClarithromycin) {
      const doseMatch = String(anticoagulantDose || '').match(/(?:^|[^0-9])(2\.5|5|10)(?:\s*mg)?(?:$|[^0-9])/i);
      const apixabanDoseMg = doseMatch ? Number(doseMatch[1]) : null;
      const frequencyKey = normalize(anticoagulantFrequency);
      const isTwiceDaily = ['twicedaily', 'every12hours', 'bid'].includes(frequencyKey);

      let usDoseText = 'US label dose pathway not personalised: enter and verify the current apixaban dose and frequency. The label-defined interaction instruction applies to 5 mg or 10 mg twice daily (reduce by 50%) and 2.5 mg twice daily (avoid combination).';
      if (isTwiceDaily && [5, 10].includes(apixabanDoseMg)) {
        usDoseText = `Entered apixaban regimen: ${anticoagulantDose} twice daily. The US label describes a 50% dose reduction with this strong dual inhibitor; this is a label rule for clinician verification, not an automatic change.`;
      } else if (isTwiceDaily && apixabanDoseMg === 2.5) {
        usDoseText = 'Entered apixaban regimen: 2.5 mg twice daily. The US label advises avoiding the combination when the patient is already receiving 2.5 mg twice daily.';
      } else if (anticoagulantDose || anticoagulantFrequency) {
        usDoseText = `Entered dose/frequency (${anticoagulantDose || 'dose not supplied'}; ${anticoagulantFrequency || 'frequency not supplied'}) does not clearly match the US label-defined twice-daily dose pathway. Verify the actual regimen; do not extrapolate a dose instruction.`;
      }

      const euText = 'EU product information: concomitant systemic treatment with strong inhibitors of both CYP3A4 and P-gp is not recommended.';
      addAlert(makeAlert(
        'high', 'Apixaban – strong dual P-gp/CYP3A4 inhibitor', name,
        `${name} may substantially increase apixaban exposure and bleeding risk. ${region === 'USA' ? usDoseText : region === 'EU' ? euText : 'India-specific dose instructions must be checked in the exact approved local insert; do not import US dose reductions.'}`,
        'High-priority prescriber/pharmacist review. Confirm current apixaban dose, frequency, indication and region-specific product information. This alert does not change the dose automatically.',
        'APIXABAN_STRONG_DUAL_INHIBITOR',
        source(region, region === 'USA' ? 'FDA Eliquis Prescribing Information' : region === 'EU' ? 'EMA Eliquis Summary of Product Characteristics' : 'Current Indian apixaban product insert', region === 'USA' ? '2.6 and 7.1' : region === 'EU' ? '4.4–4.5' : 'Drug interactions')
      ));
    }

    // Rivaroxaban: strong combined inhibitors; clarithromycin exception handled above.
    if (isRivaroxaban && isStrongDualInhibitor && !isClarithromycin) {
      addAlert(makeAlert(
        'high', 'Rivaroxaban – strong combined P-gp/CYP3A inhibitor', name,
        'Combined strong P-gp and CYP3A inhibition can increase rivaroxaban exposure and bleeding risk. The US and EU product information advise avoiding/not recommending the combination.',
        'High-priority prescriber/pharmacist review. Check the exact local product information and consider an alternative only through the treating clinician. No automatic dose adjustment is generated.',
        'RIVAROXABAN_STRONG_DUAL_INHIBITOR',
        source(region, region === 'USA' ? 'FDA Xarelto Prescribing Information' : region === 'EU' ? 'EMA Xarelto Summary of Product Characteristics' : 'Indian Rivaxa product information', region === 'USA' ? '7.2' : region === 'EU' ? '4.5' : '4.5')
      ));
    }

    // Dabigatran: P-gp inhibitor handling is indication- and renal-specific.
    if (isDabigatran && isPgpInhibitor && !isClarithromycin) {
      const namedUsDoseAgents = matchesAny(name, ['dronedarone', 'ketoconazole']);
      let severity = 'warning';
      let detail = 'P-gp inhibition may increase dabigatran exposure. Review the exact inhibitor, indication, CrCl and local product information.';
      let recommendation = 'Check the selected regional dabigatran label. Do not apply a universal dose reduction to all P-gp inhibitors.';
      if (region === 'USA') {
        if (hasValidCrcl && renalValue < 30) {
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
      } else if (region === 'USA' && !isNvaf && !isVte) {
        severity = 'review';
        detail = 'US label recommendations are indication-specific. The NVAF renal/P-gp dose pathway cannot be transferred to this indication; the applicable indication-specific label must be checked.';
        recommendation = 'Do not display or apply an NVAF dose instruction. Obtain specialist review against the current US label for this indication.';
      } else if (region === 'EU') {
        detail = 'EU product information identifies P-gp inhibition as clinically relevant. Strong P-gp inhibitor combinations such as systemic ketoconazole and dronedarone have specific avoid/contraindication instructions; amiodarone, quinidine and verapamil have separate dose guidance.';
        recommendation = 'Verify the exact inhibitor-specific SmPC instruction, renal function and indication. Do not apply the US 75 mg twice-daily rule to the EU label.';
        if (matchesAny(name, ['dronedarone', 'systemic ketoconazole'])) severity = 'high';
      } else if (region === 'INDIA') {
        detail = 'P-gp inhibition may increase dabigatran exposure. The exact Indian brand insert and renal/indication-specific instructions must be confirmed.';
        recommendation = 'Review the current Indian dabigatran insert and Cockcroft–Gault CrCl with a prescriber/pharmacist. No US/EU dose instruction is imported.';
      }
      addAlert(makeAlert(severity, 'Dabigatran – P-gp inhibitor interaction', name, detail, recommendation,
        'DABIGATRAN_PGP_INHIBITOR', source(region, region === 'USA' ? 'FDA Pradaxa Prescribing Information' : region === 'EU' ? 'EMA Pradaxa Summary of Product Characteristics' : 'Current Indian dabigatran product insert', region === 'USA' ? '7.1–7.2' : region === 'EU' ? '4.3–4.5' : 'Drug interactions')));
    }

    // Edoxaban: EU named inhibitor dose-reduction set; US NVAF no routine reduction.
    if (isEdoxaban && isPgpInhibitor && !isClarithromycin) {
      const euDoseReduction = matchesAny(name, ['ciclosporin', 'cyclosporine', 'dronedarone', 'erythromycin', 'ketoconazole']);
      let detail = 'P-gp inhibition may alter edoxaban exposure. Management differs by region and indication.';
      let recommendation = 'Verify the exact regional product information, indication, renal function and body weight. Do not automatically reduce the dose.';
      let severity = 'warning';
      if (region === 'EU' && euDoseReduction) {
        severity = 'high';
        detail = 'EU Lixiana product information specifies edoxaban 30 mg once daily when one or more listed factors apply, including concomitant ciclosporin, dronedarone, erythromycin or ketoconazole.';
        recommendation = 'Flag for prescriber verification of the full dose-reduction criteria (CrCl, weight and listed P-gp inhibitor). Do not implement an automatic dose change.';
      } else if (region === 'USA' && isNvaf) {
        detail = 'US Savaysa NVAF label: dose reduction for concomitant P-gp inhibitor use is not recommended based on ENGAGE AF-TIMI 48 clinical experience.';
        recommendation = 'Do not automatically reduce edoxaban for a P-gp inhibitor in NVAF. Check the US label and the separate VTE indication instructions.';
      } else if (region === 'INDIA') {
        detail = 'P-gp inhibition may alter edoxaban exposure. The exact Indian product insert and indication-specific dose instructions must be confirmed.';
        recommendation = 'Review the current Indian edoxaban insert, CrCl and body weight. Do not import the EU 30 mg rule or US NVAF rule without local confirmation.';
      }
      addAlert(makeAlert(severity, 'Edoxaban – P-gp inhibitor interaction', name, detail, recommendation,
        'EDOXABAN_PGP_INHIBITOR', source(region, region === 'USA' ? 'FDA Savaysa Prescribing Information' : region === 'EU' ? 'EMA Lixiana Summary of Product Characteristics' : 'Current Indian edoxaban product insert', region === 'USA' ? '7.2–7.3' : region === 'EU' ? '4.2 and 4.5' : 'Drug interactions')));
    }

    // Inducers: distinguish each drug's transporter/metabolic substrate profile.
    if (isStrongDualInducer) {
      if (isApixaban || isRivaroxaban) {
        addAlert(makeAlert(
          'high', `${anticoagulant} – strong P-gp/CYP inducer`, name,
          `${name} can reduce ${anticoagulant} exposure and may increase thromboembolic risk. US/EU labels advise avoiding concomitant strong dual inducers.`,
          'High-priority prescriber review; consider a suitable alternative anticoagulation strategy. Do not stop or change treatment without a supervised plan.',
          `${noac.toUpperCase()}_STRONG_DUAL_INDUCER`,
          source(region, region === 'USA' ? `FDA ${anticoagulant} Prescribing Information` : region === 'EU' ? `EMA ${anticoagulant} product information` : `Current Indian ${anticoagulant} product insert`, region === 'USA' ? 'Drug interactions' : region === 'EU' ? '4.5' : 'Drug interactions')
        ));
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
        addAlert(makeAlert(
          rifamycin ? 'high' : 'warning', rifamycin ? 'Edoxaban – rifampicin interaction' : 'Edoxaban – possible P-gp inducer interaction', name,
          rifamycin
            ? 'Rifampicin induces P-gp and can reduce edoxaban exposure. The US and EU product information advise avoiding concomitant use.'
            : `${name} may induce P-gp and reduce edoxaban exposure; the extent and label recommendation are less directly established for this specific inducer.`,
          rifamycin ? 'Avoid concomitant rifampicin under the US/EU label and obtain prescriber review.' : 'Manual review against the exact regional product information is required; do not assume the rifampicin instruction applies identically to every inducer.',
          'EDOXABAN_PGP_INDUCER',
          source(region, region === 'USA' ? 'FDA Savaysa Prescribing Information' : region === 'EU' ? 'EMA Lixiana Summary of Product Characteristics' : 'Current Indian edoxaban product insert', region === 'USA' ? '7.2' : region === 'EU' ? '4.5' : 'Drug interactions')
        ));
      }
    }

    // Rivaroxaban + moderate P-gp / CYP3A inhibitors with renal impairment.
    if (isRivaroxaban && isErythromycin && region === 'USA' && hasValidCrcl && renalValue >= 15 && renalValue < 80) {
      addAlert(makeAlert(
        'high', 'Rivaroxaban – erythromycin with renal impairment', name,
        `US label: avoid rivaroxaban with combined P-gp and moderate CYP3A inhibitors such as erythromycin when CrCl is 15 to <80 mL/min unless potential benefit justifies potential risk. Recorded CrCl: ${renalValue.toFixed(1)} mL/min.`,
        'High-priority prescriber/pharmacist review. Verify exact product, dose, indication and current FDA label. Do not change therapy automatically.',
        'RIVAROXABAN_MODERATE_INHIBITOR_RENAL', source('USA', 'FDA Xarelto Prescribing Information', '7.2')
      ));
    }

    // Shared pharmacodynamic bleeding-risk combinations across all four NOACs.
    if (isAntiplatelet) {
      addAlert(makeAlert(
        'warning', 'Potential additive bleeding risk – antiplatelet', name,
        'Concomitant antiplatelet therapy can increase bleeding risk with oral anticoagulants. The risk depends on the indication, number of antiplatelet agents, dose and duration.',
        'Confirm the indication and intended duration of combination therapy; assess bleeding history and monitor clinically. Do not discontinue indicated therapy solely because of this alert.',
        'ANTIPLATELET_BLEEDING_RISK', source(region, 'NOAC product information and 2024 ESC AF guideline', region === 'EU' ? '4.5; guideline Figure 9' : 'Drug interactions; guideline Figure 9')
      ));
    }
    if (isNSAID) {
      addAlert(makeAlert(
        'warning', 'Potential NSAID-associated bleeding risk', name,
        'NSAIDs can increase bleeding risk when combined with anticoagulants; some may also impair renal function and indirectly affect NOAC exposure.',
        'Review necessity, dose and duration; consider alternatives and monitor renal function and bleeding risk with the treating clinician.',
        'NSAID_BLEEDING_RISK', source(region, 'NOAC product information and 2024 ESC AF guideline', 'Drug interactions')
      ));
    }
    if (isOtherAnticoagulant) {
      addAlert(makeAlert(
        'high', 'Potential anticoagulant overlap', name,
        'Concurrent anticoagulants can substantially increase bleeding risk. A short overlap may be appropriate only as part of a defined, supervised switching protocol.',
        'Confirm whether this is an intentional transition, the exact last/first dose timing and the applicable drug-pair switching protocol.',
        'ANTICOAGULANT_OVERLAP', source(region, 'NOAC product information', 'Switching / Drug interactions')
      ));
    }
    if (isSSRISNRI) {
      addAlert(makeAlert(
        'review', 'Possible additional bleeding risk – SSRI/SNRI', name,
        'SSRIs and SNRIs may increase bleeding tendency through effects on platelet function when combined with anticoagulants.',
        'Assess overall bleeding risk and monitor clinically. Do not stop antidepressant therapy solely because of this alert.',
        'SSRI_SNRI_BLEEDING_RISK', source(region, 'NOAC product information', 'Drug interactions')
      ));
    }

    // If a medication is not in the curated list, explicitly state that it was not classified.
    const known = isClarithromycin || isStrongDualInhibitor || isStrongDualInducer || isPgpInhibitor ||
      isAntiplatelet || isNSAID || isOtherAnticoagulant || isSSRISNRI;
    if (!known) {
      addAlert(makeAlert(
        'review', 'Medicine not classified by the curated DDI rules', name,
        'This medicine is not currently mapped to a specific interaction rule in NOACare. No match does not mean that no interaction exists.',
        'Check the medicine in an up-to-date interaction database and the selected NOAC product information; document the clinical review.',
        'MEDICINE_NOT_CLASSIFIED'
      ));
    }
    });
  });

  return {
    checkedAnticoagulant: anticoagulant,
    regulatoryRegion: region,
    indication: indication || 'Not supplied',
    indicationScope: isNvaf ? 'NVAF' : isVte ? 'VTE' : indicationKey ? 'OTHER_OR_UNMAPPED' : 'NOT_SUPPLIED',
    crcl: hasValidCrcl ? renalValue : null,
    alerts,
    alertCount: alerts.length,
    ruleVersion: '2.2.0',
    evidencePolicy: 'Evidence references retain region, named document, section and verification status. Generic references are suppressed only when a more specific source for the same region is available. Null version/date means not verified in this build.',
    reviewStatus: alerts.length ? 'Clinical review required' : 'No configured interaction match',
    disclaimer: 'Curated, region-aware rule-based screening only. It is not a complete interaction database and does not establish safety when no specific interaction is detected. RxNorm-selected products are screened by verified active ingredients; unresolved products require manual review. Manually entered medicines use curated name matching. Concomitant medicine dose, route, frequency and duration are retained as context, but dose-dependent concomitant-drug rules are not implemented unless explicitly supported by a curated rule. The US apixaban strong dual-inhibitor label pathway uses the supplied apixaban dose/frequency only to tailor the review message. Verify all medicines, doses, routes, indication, renal function, current local product information and an up-to-date interaction resource. No automatic dose changes are generated.'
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
  const severityRank = value => ({
    info: 0,
    review: 1,
    warning: 2,
    high: 3,
    block: 4,
    critical: 5
  }[String(value || '').trim().toLowerCase()] ?? 1);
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
    const normalized = {
      ...item,
      title: item?.title || item?.code || 'Clinical interaction review',
      explanation: item?.explanation || item?.message || '',
      action: item?.action || item?.recommendation || '',
      // Preserve the original rule severity for audit, while exposing a
      // consistent UI severity where BLOCK/CRITICAL map to HIGH PRIORITY.
      clinicalSeverity: item?.clinicalSeverity || String(item?.severity || 'REVIEW').toUpperCase(),
      severity: displaySeverity(item?.severity),
      evidenceRefs: uniqueRefs(refs),
      sources: [{ origin, original: item }]
    };
    if (existingIndex === undefined) {
      index.set(key, output.length);
      output.push(normalized);
    } else {
      const existing = output[existingIndex];
      existing.sources.push({ origin, original: item });
      if (severityRank(item?.severity) > severityRank(existing.clinicalSeverity)) {
        existing.clinicalSeverity = String(item.severity).toUpperCase();
        existing.severity = displaySeverity(item.severity);
      }
      existing.evidenceRefs = uniqueRefs([...(existing.evidenceRefs || []), ...refs]);
      // Preserve both original rule payloads for traceability.
    }
  };
  (Array.isArray(interactionAlerts) ? interactionAlerts : []).forEach(item => add(item, 'general_ddi'));
  (Array.isArray(regionalRuleFlags) ? regionalRuleFlags : []).forEach(item => add(item, 'regional_drug_rules'));
  return output;
}
