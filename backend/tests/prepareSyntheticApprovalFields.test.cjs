"use strict";

const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { resolve } = require("node:path");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const { prepare } = require("../scripts/prepare-synthetic-approval-fields.cjs");

test("technical approval fields derive from source and do not assert approval or fixture identity", () => {
  const result = prepare([]);
  assert.match(result.purpose, /Not a receipt or approval/);
  assert.equal(result.automaticFields.psqlSha256, null);
  assert.equal(result.automaticFields.port, 55433);
  assert.equal(Object.keys(result.automaticFields.migrationSha256).length, 4);
  for (const field of ["systemIdentifier", "databaseOid", "controlOwner", "independentReviewer", "validFrom", "validUntil"]) {
    assert.equal(result.automaticFields[field], undefined);
    assert.ok(result.fieldOwners[field]);
  }
  const runner = resolve(__dirname, "../scripts/proposed-synthetic-canonical-apply.cjs");
  assert.equal(result.automaticFields.runnerSha256, createHash("sha256").update(readFileSync(runner)).digest("hex"));
});

test("optional psql argument hashes a file without executing it and rejects override inputs", () => {
  const result = prepare(["--psql", __filename]);
  assert.equal(result.automaticFields.psqlSha256, createHash("sha256").update(readFileSync(__filename)).digest("hex"));
  assert.throws(() => prepare(["--psql", "./relative"]), /absolute path/);
  assert.throws(() => prepare(["--apply-reviewed-fixture"]), /absolute path/);
  assert.throws(() => prepare(["--psql", __dirname]), /regular file/);
});
