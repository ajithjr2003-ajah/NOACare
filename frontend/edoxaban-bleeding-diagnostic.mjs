import { evaluateEdoxabanRules } from "./src/clinicalRules/edoxabanRules.js";

const base = {
  region: "USA",
  indication: "NVAF",
  age: 65,
  crcl: 70,
  weight: 70,
  concomitantMedications: ["metformin"],
  mechanicalHeartValve: "No",
  moderateSevereMitralStenosis: "No",
  triplePositiveAPS: "No",
  pregnant: "No",
  breastfeeding: "No",
  hepaticCoagulopathy: "No",
  severeHypersensitivity: "No"
};

for (const value of [undefined, "Yes", "No"]) {
  const result = evaluateEdoxabanRules({
    ...base,
    activeBleeding: value
  });

  console.log("\nINPUT:", value);
  console.log("STATUS:", result.status);
  console.log("FLAGS:", result.flags.map(f => f.code));
  console.log("DOSE:", result.doseRecommendation);
}
