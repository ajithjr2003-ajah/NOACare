const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseAdminUserIds,
  isConfiguredAdmin,
} = require("../middleware/requireAdmin");
const { validateDecisionInput } = require("../security/adminApprovalPolicy");

test("admin allowlist parses unique positive numeric IDs only", () => {
  assert.deepEqual(parseAdminUserIds("12, 34,12,0,abc,-4"), ["12", "34"]);
});

test("empty admin allowlist grants no administrator access", () => {
  assert.deepEqual(parseAdminUserIds(undefined), []);
  assert.equal(isConfiguredAdmin("12", ""), false);
});

test("only explicitly allowlisted account IDs are administrators", () => {
  assert.equal(isConfiguredAdmin("12", "12,34"), true);
  assert.equal(isConfiguredAdmin("13", "12,34"), false);
  assert.equal(isConfiguredAdmin("012", "12"), false);
  assert.equal(isConfiguredAdmin("12x", "12"), false);
});

test("approval requires an explicit decision and reason", () => {
  assert.equal(validateDecisionInput({ decision: "approve", reason: "Verified registry record." }).valid, true);
  assert.equal(validateDecisionInput({ decision: "approve", reason: "ok" }).code, "INVALID_REVIEW_REASON");
  assert.equal(validateDecisionInput({ decision: "delete", reason: "A sufficiently long reason." }).code, "INVALID_DECISION");
});

test("approve maps pending to active", () => {
  assert.equal(validateDecisionInput({ decision: "approve", reason: "Verified registration." }).accountStatus, "active");
});

test("reject maps pending to suspended", () => {
  assert.equal(validateDecisionInput({ decision: "reject", reason: "Credentials could not be verified." }).accountStatus, "suspended");
});

test("accepts PostgreSQL BIGINT administrator IDs without numeric precision loss", () => {
  const maximum = "9223372036854775807";
  assert.deepEqual(parseAdminUserIds(`${maximum},12,${maximum}`), [maximum, "12"]);
  assert.equal(isConfiguredAdmin(maximum, maximum), true);
  assert.equal(isConfiguredAdmin("9007199254740993", "9007199254740993"), true);
});

test("rejects zero, overflow, leading-zero and unsafe numeric administrator IDs", () => {
  assert.deepEqual(
    parseAdminUserIds("0,9223372036854775808,012,9007199254740993"),
    ["9007199254740993"]
  );
  assert.equal(isConfiguredAdmin("9223372036854775808", "9223372036854775808"), false);
  assert.equal(isConfiguredAdmin("012", "12"), false);
  assert.equal(isConfiguredAdmin(9007199254740992, "9007199254740992"), false);
});