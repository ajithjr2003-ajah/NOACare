"use strict";

const { validateMongoEnv } = require("./releaseEnv");

// Connectivity only: all existing application repositories remain PostgreSQL.
function mongoConnectivityEnabled(env = process.env) {
  const flag = env.NOACARE_MONGO_CONNECTIVITY_ENABLED;
  if (flag === undefined || flag === "" || flag === "false") return false;
  if (flag !== "true") throw new Error("Invalid MongoDB connectivity setting");
  if (env.NODE_ENV === "test" || env.NOACARE_TEST_MODE === "true" ||
      env.NOACARE_ISOLATED_TEST_MODE === "true" || env.NOACARE_PILOT_MODE === "true") {
    throw new Error("Atlas connectivity must not run in the existing test/pilot runtime");
  }
  const { uri } = validateMongoEnv(env);
  let url;
  try { url = new URL(uri); } catch { throw new Error("Invalid Atlas URI"); }
  if (url.protocol !== "mongodb+srv:" || !url.hostname.endsWith(".mongodb.net")) {
    throw new Error("Atlas SRV URI required for connectivity mode");
  }
  for (const [key, value] of url.searchParams) {
    const k = key.toLowerCase();
    if (["tlsinsecure", "tlsallowinvalidcertificates", "tlsallowinvalidhostnames",
         "tlsdisablecertificaterevocationcheck", "tlsdisableocspendpointcheck"].includes(k) ||
        (["tls", "ssl"].includes(k) && value.toLowerCase() !== "true")) {
      throw new Error("Insecure Atlas TLS settings are not allowed");
    }
  }
  return true;
}

function createMongoRuntime({ pool, env = process.env, loadMongo = () => require("./mongoClient") }) {
  const enabled = mongoConnectivityEnabled(env);
  let mongo;
  let database;
  let closing;
  return {
    enabled,
    async connect() {
      if (!enabled) return null;
      mongo = loadMongo();
      database = await mongo.connectMongo();
      return database;
    },
    async readiness() {
      await pool.query("SELECT 1");
      if (enabled) {
        if (!database) throw new Error("Atlas connection not initialized");
        const result = await database.command({ ping: 1 });
        if (result?.ok !== 1) throw new Error("Atlas ping failed");
      }
    },
    end() {
      if (!closing) {
        closing = (async () => {
          const operations = [Promise.resolve().then(() => pool.end())];
          if (mongo) operations.push(Promise.resolve().then(() => mongo.closeMongo()));
          const results = await Promise.allSettled(operations);
          database = undefined;
          if (results.some(result => result.status === "rejected")) {
            throw new Error("Database shutdown failed");
          }
        })();
      }
      return closing;
    }
  };
}

module.exports = { mongoConnectivityEnabled, createMongoRuntime };
