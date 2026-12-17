"use strict";

const { createHash } = require("node:crypto");
const { readFileSync, statSync } = require("node:fs");
const { isAbsolute, resolve } = require("node:path");
const { TARGET } = require("./synthetic-db-preflight.cjs");
const { pinned, readPinnedSql } = require("./proposed-synthetic-canonical-apply.cjs");

function hashFile(file) {
  if (!statSync(file).isFile()) throw new Error("Expected a regular file for hashing");
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function prepare(args) {
  if (args.length !== 0 && (args.length !== 2 || args[0] !== "--psql" || !isAbsolute(args[1]))) {
    throw new Error("Use no arguments or --psql <absolute path to binary>; the binary will not be run");
  }
  readPinnedSql();
  return {
    purpose: "Technical reference only. Not a receipt or approval.",
    automaticFields: {
      policyId: "NOACARE-SYNTHETIC-CANONICAL-01",
      policySha256: hashFile(resolve(__dirname, "../../pilot/NOACare_Proposed_Synthetic_Database_Testing_Policy.md")),
      runnerSha256: hashFile(resolve(__dirname, "proposed-synthetic-canonical-apply.cjs")),
      psqlSha256: args.length === 2 ? hashFile(args[1]) : null,
      migrationSha256: pinned,
      host: TARGET.host,
      port: TARGET.port,
      database: TARGET.database,
      role: TARGET.user
    },
    fieldOwners: {
      systemIdentifier: "Fixture provisioner from the authorized target",
      databaseOid: "Fixture provisioner from the authorized target",
      validFrom: "Independent approval ceremony",
      validUntil: "Independent approval ceremony",
      controlOwner: "Authorized database installation control owner",
      independentReviewer: "Independent exact-schema reviewer"
    },
    use: "Recompute against final reviewed enabled bytes. Supply independently obtained fields and signatures outside this tool."
  };
}

if (require.main === module) {
  try {
    console.log(JSON.stringify(prepare(process.argv.slice(2)), null, 2));
  } catch (error) {
    console.error("Technical field preparation failed:", error.message);
    process.exitCode = 1;
  }
}
module.exports = { prepare };
