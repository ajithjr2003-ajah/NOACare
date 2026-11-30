/**
 * NOACare clinical-rule adapter.
 * Maps the Step 1–3 and Step 4 form data to the four drug rule engines.
 * RxNorm products are passed to ingredient-level rules only when ingredient
 * resolution is explicitly verified. Unresolved products are handled by the
 * general DDI checker as manual-review items; their display names are not
 * treated as active ingredients.
 */
import { evaluateApixaban } from '../clinicalRules/apixabanRules';
import { evaluateDabigatranRules } from '../clinicalRules/dabigatranRules';
import { evaluateEdoxabanRules } from '../clinicalRules/edoxabanRules';
import { evaluateRivaroxabanRules } from '../clinicalRules/rivaroxabanRules';

const text = (value) => String(value ?? '').trim();
const yes = (value) => value === 'Yes' || value === true;
const no = (value) => value === 'No' || value === false;
const isKnownYesNo = (value) => value === 'Yes' || value === 'No' || value === true || value === false;

export function getMedicationNames(medications = []) {
  if (!Array.isArray(medications)) return [];
  return medications.flatMap((medicine) => {
    if (typeof medicine === 'string') return [text(medicine)].filter(Boolean);

    const isRxNorm = medicine?.source === 'RxNorm' || Boolean(medicine?.rxnormId);
    if (isRxNorm) {
      const verified = medicine?.ingredientResolutionStatus === 'resolved' &&
        Array.isArray(medicine?.ingredients) &&
        medicine.ingredients.length > 0;
      if (!verified) return [];
      return medicine.ingredients
        .map((item) => text(item?.name))
        .filter(Boolean);
    }

    return [text(medicine?.name)].filter(Boolean);
  });
}

function normalizeResult(drug, raw, warningCodePrefix = 'CLINICAL_RULE') {
  if (!raw || typeof raw !== 'object') {
    return {
      drug,
      status: 'MANUAL_REVIEW_REQUIRED',
      flags: [{
        severity: 'REVIEW',
        code: 'RULE_RESULT_UNAVAILABLE',
        message: 'The clinical rule engine did not return a usable result. Manual clinician review is required.'
      }],
      disclaimer: 'No result is not evidence of safety. Verify the current local product information.'
    };
  }

  const flags = Array.isArray(raw.flags) ? raw.flags : [];
  const warnings = Array.isArray(raw.warnings) ? raw.warnings : [];
  const normalizedFlags = [
    ...flags,
    ...warnings.map((message, index) => ({
      severity: 'REVIEW',
      code: `${warningCodePrefix}_WARNING_${index + 1}`,
      message: String(message)
    }))
  ];

  return {
    drug,
    status: raw.status || 'MANUAL_REVIEW_REQUIRED',
    flags: normalizedFlags,
    ruleVersion: raw.ruleVersion || null,
    sourceSet: raw.sourceSet || raw.source || null,
    disclaimer: raw.disclaimer || 'Decision support only. Verify the current local product information and complete clinician review.',
    raw
  };
}

export function evaluateNoacClinicalRules({
  drug,
  patient = {},
  clinicalInfo = {},
  laboratoryVitals = {},
  medications = [],
  region = '',
  apixabanProfile = '',
  additionalSafety = {}
} = {}) {
  const selectedDrug = text(drug).toLowerCase();
  const indication = text(
    clinicalInfo.indication || clinicalInfo.primaryIndication || clinicalInfo.condition
  ).toUpperCase();
  const crcl = laboratoryVitals.crcl ?? null;
  const medNames = getMedicationNames(medications);
  const activeBleedingKnown =
    isKnownYesNo(clinicalInfo.activeMajorBleeding) ||
    isKnownYesNo(laboratoryVitals.activeBleeding);
  const activeBleeding =
    yes(clinicalInfo.activeMajorBleeding) || yes(laboratoryVitals.activeBleeding);
  const childPugh =
    laboratoryVitals?.childPugh?.category ||
    laboratoryVitals?.childPughCategory ||
    (typeof laboratoryVitals?.childPugh === 'string' ? laboratoryVitals.childPugh : '');
  const liverDisease = laboratoryVitals.liverDisease || 'Unknown';
  const cirrhosis = laboratoryVitals.cirrhosis || 'Unknown';
  const pregnant = yes(clinicalInfo.pregnancy);
  const breastfeeding = yes(additionalSafety.breastfeeding);
  const mechanicalValve = yes(clinicalInfo.mechanicalValve);
  const moderateSevereMitralStenosis = yes(clinicalInfo.rheumaticMitralStenosis);
  const triplePositiveAPS = yes(additionalSafety.triplePositiveAPS);
  const hepaticCoagulopathy = yes(additionalSafety.hepaticCoagulopathy);

  try {
    if (selectedDrug === 'apixaban') {
      const raw = evaluateApixaban({
        indication,
        age: patient.age,
        weightKg: patient.weight,
        crcl,
        serumCreatinineMgDl: laboratoryVitals.serumCreatinine,
        childPughClass: childPugh,
        medications: medNames,
        activePathologicalBleeding: activeBleedingKnown ? activeBleeding : null,
        severeHypersensitivity: additionalSafety.severeHypersensitivity || 'Unknown',
        hepaticCoagulopathyWithBleedingRisk: additionalSafety.hepaticCoagulopathy || 'Unknown',
        mechanicalHeartValve: clinicalInfo.mechanicalValve || 'Unknown',
        triplePositiveAPS: additionalSafety.triplePositiveAPS || 'Unknown',
        pregnancy: clinicalInfo.pregnancy || 'Unknown',
        breastfeeding: additionalSafety.breastfeeding || 'Unknown'
      }, { labelProfile: apixabanProfile });
      return normalizeResult('Apixaban', raw, 'APIXABAN');
    }

    if (selectedDrug === 'dabigatran') {
      const raw = evaluateDabigatranRules({
        age: patient.age,
        region,
        indication,
        crcl,
        medications: medNames
      });
      return normalizeResult('Dabigatran', raw, 'DABIGATRAN');
    }

    if (selectedDrug === 'edoxaban') {
      const raw = evaluateEdoxabanRules({
        age: patient.age,
        region,
        indication,
        crcl,
        weight: patient.weight,
        concomitantMedications: medNames,
        activeBleeding: activeBleedingKnown ? activeBleeding : undefined,
        mechanicalHeartValve: yes(clinicalInfo.mechanicalValve),
        moderateSevereMitralStenosis,
        triplePositiveAPS,
        pregnant,
        breastfeeding,
        hepaticCoagulopathy
      });

      if (!raw || typeof raw !== 'object') {
        return normalizeResult('Edoxaban', raw, 'EDOXABAN');
      }

      const unknownSafety = [];
      if (!isKnownYesNo(clinicalInfo.mechanicalValve)) unknownSafety.push('Mechanical heart-valve status is unknown; confirm rather than assuming No.');
      if (!isKnownYesNo(clinicalInfo.rheumaticMitralStenosis)) unknownSafety.push('Moderate/severe mitral-stenosis status is unknown; confirm rather than assuming No.');
      if (!isKnownYesNo(additionalSafety.triplePositiveAPS)) unknownSafety.push('Triple-positive APS status is unknown; a general APS history does not establish triple-positive status.');
      if (!isKnownYesNo(additionalSafety.hepaticCoagulopathy)) unknownSafety.push('Hepatic coagulopathy status is unknown; confirm rather than assuming No.');
      if (!isKnownYesNo(clinicalInfo.pregnancy)) unknownSafety.push('Pregnancy status is unknown; confirm rather than assuming No.');
      if (!isKnownYesNo(additionalSafety.breastfeeding)) unknownSafety.push('Breastfeeding status is unknown; confirm rather than assuming No.');

      const flags = Array.isArray(raw.flags) ? raw.flags : [];
      raw.flags = [
        ...flags,
        ...unknownSafety.map((message, index) => ({
          severity: 'REVIEW',
          code: `SAFETY_STATUS_UNKNOWN_${index + 1}`,
          message
        }))
      ];
      if (unknownSafety.length && !String(raw.status || '').includes('BLOCK')) {
        raw.status = 'MANUAL_REVIEW_REQUIRED';
      }
      return normalizeResult('Edoxaban', raw, 'EDOXABAN');
    }

    if (selectedDrug === 'rivaroxaban') {
      const raw = evaluateRivaroxabanRules({
        age: patient.age,
        region,
        indication,
        crcl,
        childPugh,
        liverDisease,
        cirrhosis,
        pregnant,
        breastfeeding,
        activeBleeding: activeBleedingKnown ? activeBleeding : undefined,
        hepaticCoagulopathy,
        concomitantMedications: medNames
      });
      return normalizeResult('Rivaroxaban', raw, 'RIVAROXABAN');
    }

    return null;
  } catch (error) {
    return normalizeResult(selectedDrug || 'Unknown', {
      status: 'MANUAL_REVIEW_REQUIRED',
      flags: [{
        severity: 'BLOCK',
        code: 'RULE_ENGINE_ERROR',
        message: `Clinical rule evaluation failed: ${error?.message || 'Unknown error'}. Do not rely on this assessment; check the application logs and obtain manual review.`
      }],
      disclaimer: 'Rule engine error. No assessment should be interpreted as complete.'
    });
  }
}
