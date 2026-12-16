"use strict";

const assert = require("node:assert/strict");
const { createServer } = require("node:net");
const test = require("node:test");
const { assertSyntheticApiPortAvailable } = require("../scripts/synthetic-e2e-port-guard.cjs");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

async function listenEphemeral() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return server;
}

async function closeServer(server) {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

test("synthetic API preflight accepts an available loopback port", async () => {
  const server = await listenEphemeral();
  const port = server.address().port;
  await closeServer(server);
  await assert.doesNotReject(assertSyntheticApiPortAvailable(port));
  const rebound = createServer();
  try {
    await new Promise((resolve, reject) => {
      rebound.once("error", reject);
      rebound.listen(port, "127.0.0.1", resolve);
    });
  } finally { if (rebound.listening) await closeServer(rebound); }
});

test("occupied synthetic API port is rejected, without disturbing its listener", async () => {
  const server = await listenEphemeral();
  try {
    await assert.rejects(assertSyntheticApiPortAvailable(server.address().port), /unavailable.*not modified/);
    assert.equal(server.listening, true);
  } finally { await closeServer(server); }
});

test("invalid and ambiguous port inputs fail closed", async () => {
  for (const value of [0, -1, 65536, 1.5, "5001", null, {}, NaN, Infinity]) {
    await assert.rejects(assertSyntheticApiPortAvailable(value), /Invalid synthetic API port/);
  }
});

test("production synthetic E2E checks the API port before database connection or seed", () => {
  const text = readFileSync(resolve(__dirname, "../scripts/synthetic-db-e2e.cjs"), "utf8");
  const preflight = text.indexOf("await assertSyntheticApiPortAvailable(5001)");
  const connect = text.indexOf("await db.connect()");
  const seed = text.indexOf("await seedAdministrator(db, password)");
  assert.ok(preflight > 0 && connect > preflight && seed > connect);
  assert.match(text, /await waitForServer\(child\);/);
});


test("synthetic database scenario verifies cross-owner writes cannot alter the persisted row", () => {
  const source = readFileSync(resolve(__dirname, "../scripts/synthetic-db-e2e.cjs"), "utf8");
  const crossOwner = source.indexOf('await other.request("PATCH", path, 409');
  const crossOwnerLab = source.indexOf('await other.request("PATCH", `${path}/laboratory`, 409');
  const crossOwnerMeds = source.indexOf('await other.request("PATCH", `${path}/medications`, 409');
  const crossOwnerComplete = source.indexOf('await other.request("PATCH", `${path}/complete`, 404');
  const dbRow = source.indexOf('SELECT version, current_step, status FROM public.assessments');
  const ownerSave = source.indexOf('await owner.request("PATCH", path, 200, { clinicalInfo');
  assert.ok(crossOwner > 0 && crossOwner < crossOwnerLab && crossOwnerLab < crossOwnerMeds &&
    crossOwnerMeds < crossOwnerComplete && crossOwnerComplete < dbRow && dbRow < ownerSave);
  assert.match(source, /unchanged\.version, unchanged\.current_step, unchanged\.status/);
});
