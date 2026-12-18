import assert from "node:assert/strict";
import { DABIGATRAN_RULE_VERSION, DABIGATRAN_SOURCES } from "./dabigatranRules.js";

const india = DABIGATRAN_SOURCES.INDIA;
assert.equal(DABIGATRAN_RULE_VERSION, "1.1.0-review");
assert.match(india.title, /PRADAXA.*Boehringer Ingelheim/i);
assert.match(india.version, /03-Jan-2020.*37-page/i);
assert.doesNotMatch(india.title, /AFOGATRAN|Torrent/i);
assert.doesNotMatch(india.version, /42-page|02-Dec-2026/i);
assert.match(india.note, /37-page PRADAXA India Product Information/i);
console.log("PASS: Dabigatran India source metadata matches the supplied 37-page PRADAXA PI revision 03-Jan-2020.");
console.log("PASS: No unsupported Torrent AFOGATRAN / 42-page source attribution remains in the India source record.");
console.log("Reminder: provenance correction only; clinical dosing and interaction rules still require independent verification.");
