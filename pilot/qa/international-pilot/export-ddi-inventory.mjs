// Reproduce a bounded executable probe, without interpreting a completed DDI
// screen as clinical clearance. Expected clinical outcomes are tested separately.
import { writeFile } from 'node:fs/promises';
import { ddiSelectorInventory, DDI_RULE_VERSION, pharmacodynamicRules } from '../../../frontend/src/components/interactionKnowledgeBase.js';
import { analyzeNoacInteractions } from '../../../frontend/src/components/medicationInteractionChecker.js';

const destination = new URL('../../evidence/', import.meta.url);
const documentedProducts = [
  ['USA', 'apixaban', 'Eliquis', null],
  ['USA', 'rivaroxaban', 'Xarelto', null],
  ['USA', 'dabigatran', 'Pradaxa', null],
  ['USA', 'edoxaban', 'Savaysa', null],
  ['EU', 'apixaban', 'Eliquis', null],
  ['EU', 'rivaroxaban', 'Xarelto', null],
  ['EU', 'dabigatran', 'Pradaxa', null],
  ['EU', 'edoxaban', 'Lixiana', null],
  ['INDIA', 'apixaban', 'Pfizer India Eliquis', 'PFIZER_INDIA_PI'],
  ['INDIA', 'rivaroxaban', 'Abbott Rivaxa', 'RIVAXA'],
  ['INDIA', 'dabigatran', 'Unresolved individual products', null],
  ['INDIA', 'edoxaban', 'Unresolved individual products', null]
];
const medicationById = new Map();
for (const entries of Object.values(ddiSelectorInventory.classes)) {
  for (const { canonicalId, name } of entries) {
    if (!medicationById.has(canonicalId)) medicationById.set(canonicalId, name);
  }
}
const csvRows = [[
  'Region', 'Drug', 'Product', 'Indication', 'CrCl', 'Number of canonical ingredient probes',
  'Screen completed', 'Screen incomplete', 'Required safety review alerts observed',
  'Status scope'
]];
const observations = [];
for (const [region, drug, product, profile] of documentedProducts) {
  for (const indication of ['NVAF', 'DVT']) {
    const complete = [];
    const incomplete = [];
    const alertCodes = new Set();
    for (const [ingredientId, name] of medicationById) {
      const result = analyzeNoacInteractions({
        regulatoryRegion: region, anticoagulant: drug, indication, crcl: 64,
        medicationReconciliationStatus: 'COMPLETE',
        medications: [{ name, route: 'oral', routeConfirmed: true }],
        indiaProduct: profile ? { profile, currentLabelAndAuthorizationConfirmed: true } : undefined
      });
      for (const alert of result.alerts) alertCodes.add(alert.code);
      observations.push({
        region, drug, product, indication, ingredientId, submittedName: name,
        screeningStatus: result.screeningStatus, coverageIssues: result.coverageIssues,
        alerts: result.alerts.map(({ code, severity, labelDisposition, evidenceRefs }) =>
          ({ code, severity, labelDisposition: labelDisposition ?? null, evidenceRefs }))
      });
      (result.screeningCompleted ? complete : incomplete).push(ingredientId);
    }
    csvRows.push([region, drug, product, indication, 64, medicationById.size, complete.length, incomplete.length,
      [...alertCodes].sort().join('; '),
      'Observed isolated single oral entries. Completed screening does not establish safety, product authorization or dose eligibility.']);
  }
}
const csv = csvRows.map(row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',')).join('\n');
await writeFile(new URL('NOACare_Pilot_DDI_Executable_Probe_Matrix.csv', destination), csv + '\n');
await writeFile(new URL('NOACare_Pilot_DDI_Knowledge_Base.json', destination), JSON.stringify({
  version: DDI_RULE_VERSION,
  selectorInventory: ddiSelectorInventory,
  pharmacodynamicRules,
  probeContext: {
    indications: ['NVAF', 'DVT'], crcl: 64, route: 'oral', verifiedReconciliation: true,
    denominator: observations.length,
    warning: 'This finite probe describes software behavior only. Conditional product, renal, route, dose and multidrug contexts and independent clinical appropriateness are outside this probe denominator.'
  },
  observations
}, null, 2) + '\n');
console.log(`DDI: ${ddiSelectorInventory.canonicalIdCount} canonical selectors; ${observations.length} fixed-context single-ingredient probes across 12 drug-region pairs.`);
