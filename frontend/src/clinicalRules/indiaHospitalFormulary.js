export const INDIA_HOSPITAL_FORMULARY = [
  { brand: "Xarelto", ingredient: "rivaroxaban", strengths: [15, 20] },
  { brand: "Rovor", ingredient: "rivaroxaban", strengths: [10, 20] },
  { brand: "Ixarola", ingredient: "rivaroxaban", strengths: [15] },
  { brand: "Rivaban", ingredient: "rivaroxaban", strengths: [2.5] },
  { brand: "Rivaroxaban", ingredient: "rivaroxaban", strengths: [] },
  { brand: "Elixaban", ingredient: "apixaban", strengths: [2.5, 5] },
  { brand: "Eliquis", ingredient: "apixaban", strengths: [2.5] },
  { brand: "Apixaban", ingredient: "apixaban", strengths: [] },
  { brand: "Dabigatran", ingredient: "dabigatran", strengths: [110] },
  { brand: "Dabigat", ingredient: "dabigatran", strengths: [75, 110, 150] },
  { brand: "Dablexa", ingredient: "dabigatran", strengths: [75, 150] },
  { brand: "Dabigatran etexilate", ingredient: "dabigatran", strengths: [] }
].map(item => Object.freeze({
  ...item,
  strengths: Object.freeze(item.strengths),
  region: "INDIA",
  source: "HOSPITAL_REPORTED",
  identityVerified: false,
  prescribingInformationVerified: false,
  prescribingAuthorized: false
}));

Object.freeze(INDIA_HOSPITAL_FORMULARY);

export function findIndiaHospitalMedicine(name) {
  if (typeof name !== "string") return null;

  const normalized = name.trim().toLowerCase();

  return INDIA_HOSPITAL_FORMULARY.find(
    item => item.brand.toLowerCase() === normalized
  ) ?? null;
}