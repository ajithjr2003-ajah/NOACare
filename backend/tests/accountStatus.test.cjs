const assert = require("node:assert/strict");
const {
  NEW_REGISTRATION_STATUS,
  getInactiveAccountMessage,
} = require("../security/accountStatus");

assert.equal(NEW_REGISTRATION_STATUS, "pending");
assert.match(getInactiveAccountMessage("pending"), /awaiting verification/i);
assert.match(getInactiveAccountMessage("pending"), /cannot access/i);
assert.match(getInactiveAccountMessage("suspended"), /suspended or disabled/i);
assert.match(getInactiveAccountMessage("disabled"), /suspended or disabled/i);
assert.match(getInactiveAccountMessage("unexpected"), /not active/i);

console.log("6/6 account-status policy tests passed.");
