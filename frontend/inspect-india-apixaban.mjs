import { createServer } from 'vite';

const vite = await createServer({
  configFile: './vite.config.js',
  server: { middlewareMode: true },
  appType: 'custom'
});

try {
  const { evaluateNoacClinicalRules } =
    await vite.ssrLoadModule('/src/components/noacClinicalRuleAdapter.js');

  const result = evaluateNoacClinicalRules({
    drug: 'apixaban',
    region: 'India',
    apixabanProfile: 'PFIZER_INDIA_PI',

    patient: {
      age: 65,
      sex: 'Male',
      weight: 75,
      creatinine: 1.0
    },

    clinicalInfo: {
      indication: 'NVAF',
      activeMajorBleeding: 'No',
      mechanicalValve: 'No',
      rheumaticMitralStenosis: 'No',
      pregnancy: 'No'
    },

    laboratoryVitals: {
      activeBleeding: 'No',
      crcl: 80,
      serumCreatinine: 1.0,
      childPughCategory: 'A',
      liverDisease: 'No',
      cirrhosis: 'No'
    },

    medications: [],
    medicationReconciliationStatus: 'EMPTY_CONFIRMED',
    unresolvedMedicationCount: 0,

    additionalSafety: {
      severeHypersensitivity: 'No',
      hepaticCoagulopathy: 'No',
      triplePositiveAPS: 'No',
      breastfeeding: 'No',
      liverDiseaseExpectedImpactOnSurvival: 'No'
    }
  });

  console.log(JSON.stringify(result, null, 2));
} finally {
  await vite.close();
}
