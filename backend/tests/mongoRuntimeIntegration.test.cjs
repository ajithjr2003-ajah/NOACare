"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { mongoConnectivityEnabled, createMongoRuntime } = require("../config/mongoRuntime");
const env = { NOACARE_MONGO_CONNECTIVITY_ENABLED: "true", MONGODB_URI: "mongodb+srv://example.invalid@synthetic.mongodb.net/", MONGODB_DB_NAME: "noacare_synthetic" };
function harness(e = env, options = {}) {
  const calls = [];
  const db = { command: async cmd => { calls.push(["ping", cmd]); if (options.pingError) throw Error("offline"); return { ok: options.pingOk ?? 1 }; } };
  const pool = { query: async q => { calls.push(["pg", q]); if (options.pgError) throw Error("offline"); }, end: async () => { calls.push(["pgEnd"]); if (options.pgEndError) throw Error("offline"); } };
  const loadMongo = () => { calls.push(["load"]); return { connectMongo: async () => { calls.push(["connect"]); if (options.connectError) throw Error("offline"); return db; }, closeMongo: async () => { calls.push(["mongoEnd"]); if (options.mongoEndError) throw Error("offline"); } }; };
  return { calls, db, runtime: createMongoRuntime({ pool, env: e, loadMongo }) };
}
test("disabled by default, no Mongo load or ping", async () => {
  const {runtime,calls} = harness({}); assert.equal(runtime.enabled,false); assert.equal(await runtime.connect(),null); await runtime.readiness(); await runtime.end(); assert.deepEqual(calls, [["pg","SELECT 1"],["pgEnd"]]);
});
test("invalid flag rejected", () => assert.throws(() => mongoConnectivityEnabled({NOACARE_MONGO_CONNECTIVITY_ENABLED:"yes"}), /Invalid/));
test("existing isolated and pilot modes reject Atlas", () => {
  for (const key of ["NOACARE_TEST_MODE","NOACARE_ISOLATED_TEST_MODE","NOACARE_PILOT_MODE"]) assert.throws(() => mongoConnectivityEnabled({...env,[key]:"true"}), /test\/pilot/);
  assert.throws(() => mongoConnectivityEnabled({...env,NODE_ENV:"test"}), /test\/pilot/);
});
test("requires database and Atlas SRV hostname", () => {
  assert.throws(() => mongoConnectivityEnabled({...env,MONGODB_DB_NAME:"admin"}));
  assert.throws(() => mongoConnectivityEnabled({...env,MONGODB_URI:"mongodb://localhost"}));
  assert.throws(() => mongoConnectivityEnabled({...env,MONGODB_URI:"mongodb+srv://foo.example.org/"}));
});
test("rejects insecure TLS URI options", () => {
  for (const query of ["tls=false","SSL=false","tlsInsecure=true","TLSAllowInvalidCertificates=true","tlsAllowInvalidHostnames=true","tlsDisableOCSPEndpointCheck=true"]) assert.throws(() => mongoConnectivityEnabled({...env,MONGODB_URI:env.MONGODB_URI+"?"+query}), /Insecure/);
});
test("requires connection before readiness; then checks both", async () => {
  const {runtime,db,calls} = harness(); await assert.rejects(runtime.readiness(), /not initialized/); assert.equal(await runtime.connect(),db); await runtime.readiness(); assert.deepEqual(calls, [["pg","SELECT 1"],["load"],["connect"],["pg","SELECT 1"],["ping",{ping:1}]]);
});
test("PostgreSQL unavailable makes readiness fail", async () => {const {runtime}=harness(env,{pgError:true}); await runtime.connect(); await assert.rejects(runtime.readiness());});
test("MongoDB unavailable or non-ok makes readiness fail", async () => {for(const options of [{pingError:true},{pingOk:0}]){const {runtime}=harness(env,options);await runtime.connect();await assert.rejects(runtime.readiness());}});
test("connection failure propagates and both connections clean up", async () => {const {runtime,calls}=harness(env,{connectError:true});await assert.rejects(runtime.connect());await runtime.end();assert.ok(calls.some(x=>x[0]==="mongoEnd"));assert.ok(calls.some(x=>x[0]==="pgEnd"));});
test("shutdown idempotent and closes both", async () => {const {runtime,calls}=harness();await runtime.connect();const first=runtime.end();assert.equal(first,runtime.end());await first;assert.equal(calls.filter(x=>x[0]==="mongoEnd").length,1);assert.equal(calls.filter(x=>x[0]==="pgEnd").length,1);});
test("shutdown attempts both even on failure", async () => {for(const options of [{pgEndError:true},{mongoEndError:true}]){const {runtime,calls}=harness(env,options);await runtime.connect();await assert.rejects(runtime.end(),/shutdown failed/);assert.ok(calls.some(x=>x[0]==="mongoEnd"));assert.ok(calls.some(x=>x[0]==="pgEnd"));}});
