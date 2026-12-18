import { evaluateApixaban } from "./src/clinicalRules/apixabanRules.js";

const patient = {
  indication: "NVAF",
  age: 82,
  weightKg: 55,
  serumCreatinineMgDl: 1.6,
  crcl: 45,
  childPughClass: "A",
  medications: [],
  activePathologicalBleeding: false,
  severeHypersensitivity: false,
  hepaticCoagulopathyWithBleedingRisk: false,
  mechanicalHeartValve: false,
  triplePositiveAPS: false
};

const result = evaluateApixaban(patient, {
  labelProfile: "DR_REDDY_PI"
});

console.log(JSON.stringify({
  status: result.status,
  dose: result.dose,
  doseGenerated: result.doseGenerated,
  warnings: result.warnings
}, null, 2));
