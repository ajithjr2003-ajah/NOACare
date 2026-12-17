const assert = require("node:assert/strict");
const { normalizeRegulatoryRegion } = require("./validation/regulatoryRegion");

assert.equal(normalizeRegulatoryRegion("India"), "India");
assert.equal(normalizeRegulatoryRegion("USA"), "USA");
assert.equal(normalizeRegulatoryRegion("EU"), "EU");
assert.equal(normalizeRegulatoryRegion(undefined), null);
assert.equal(normalizeRegulatoryRegion(null), null);
assert.equal(normalizeRegulatoryRegion(""), null);
assert.equal(normalizeRegulatoryRegion("UK"), false);
assert.equal(normalizeRegulatoryRegion("india"), false);
assert.equal(normalizeRegulatoryRegion(" USA "), "USA");

console.log("PASS: 9 regulatory-region normalization assertions.");
