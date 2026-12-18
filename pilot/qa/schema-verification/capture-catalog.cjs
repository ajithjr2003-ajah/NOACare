"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { Client } = require("../../../backend/node_modules/pg");

const TARGET = Object.freeze({
  host: "127.0.0.1",
  port: 55433,
  database: "noacare_fresh_install_test",
  user: "noacare_isolated_admin",
});

async function main() {
  if (process.argv.length !== 2 || process.env.NODE_ENV === "production" ||
      process.env.DATABASE_URL?.trim() || process.env.PGSERVICE?.trim() ||
      process.env.PGOPTIONS?.trim()) {
    throw new Error("Catalog capture requires the isolated review environment and accepts no target overrides.");
  }

  const client = new Client({
    ...TARGET,
    password: process.env.NOACARE_SCHEMA_REVIEW_PASSWORD,
    ssl: false,
    connectionTimeoutMillis: 5000,
    application_name: "noacare_schema_review_read_only",
  });
  await client.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await client.query("SET LOCAL statement_timeout TO '5s'");
    const { rows: [identity] } = await client.query(
      `SELECT pg_catalog.current_database() AS database, current_user AS role,
              pg_catalog.host(pg_catalog.inet_server_addr()) AS host,
              pg_catalog.inet_server_port() AS port,
              pg_catalog.current_setting('transaction_read_only') AS read_only`
    );
    if (identity.host !== TARGET.host || identity.port !== TARGET.port ||
        identity.database !== TARGET.database || identity.role !== TARGET.user ||
        identity.read_only !== "on") {
      throw new Error("Unexpected database identity or transaction mode.");
    }

    const sql = await fs.readFile(path.join(__dirname, "catalog-read-only.sql"), "utf8");
    const { rows: [snapshot] } = await client.query(sql);
    await client.query("ROLLBACK");
    console.log(JSON.stringify({ identity, ...snapshot.catalog }, null, 2));
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error("Catalog capture failed:", error.message);
  process.exitCode = 1;
});
