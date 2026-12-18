const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const http = require("node:http");

process.env.JWT_SECRET = "NOACare-Phase15-Authenticated-Test-Only-Secret";

const pool = require("../config/db");

let accountStatus = "active";
let databaseTokenVersion = 7;
let rxNormFetchCalls = 0;

const originalQuery = pool.query;
const originalFetch = global.fetch;

pool.query = async () => ({
  rowCount: 1,
  rows: [{
    id: "123",
    account_status: accountStatus,
    token_version: databaseTokenVersion,
  }],
});

// This mock is used only by the RxNorm route.
// Local test-server requests use http.request(), never global.fetch().
global.fetch = async (url) => {
  rxNormFetchCalls++;

  assert.match(String(url), /^https:\/\/rxnav\.nlm\.nih\.gov\//);

  return {
    ok: true,
    status: 200,
    json: async () => ({
      approximateGroup: {
        candidate: [{
          rxcui: "1191",
          rxaui: "12345",
          name: "aspirin 325 MG Oral Tablet",
          score: "100",
          rank: "1",
        }],
      },
    }),
  };
};

const app = express();
app.use("/api/drugs", require("../routes/drugSearch"));

function makeToken(tokenVersion = 7) {
  return jwt.sign(
    {
      sub: "123",
      role: "pharmacist",
      tokenVersion,
    },
    process.env.JWT_SECRET,
    {
      issuer: "NOACare",
      audience: "NOACare-API",
      expiresIn: "5m",
    }
  );
}

function requestLocalServer(baseUrl, path, token) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);

    const options = {
      method: "GET",
      hostname: url.hostname,
      port: Number(url.port),
      path: `${url.pathname}${url.search}`,
      headers: {},
    };

    if (token) {
      options.headers.Authorization = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let rawBody = "";

      res.setEncoding("utf8");

      res.on("data", (chunk) => {
        rawBody += chunk;
      });

      res.on("end", () => {
        let body;

        try {
          body = JSON.parse(rawBody);
        } catch {
          return reject(
            new Error(`Expected JSON response; received: ${rawBody}`)
          );
        }

        resolve({
          status: res.statusCode,
          body,
        });
      });
    });

    req.on("error", reject);
    req.setTimeout(5000, () => {
      req.destroy(new Error("Local test request timed out."));
    });

    req.end();
  });
}

test("authenticated RxNorm access and account-status gates", async (t) => {
  let server;

  try {
    server = http.createServer(app);

    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });

    const address = server.address();
    assert.ok(address && typeof address === "object");

    const baseUrl = `http://127.0.0.1:${address.port}`;

    await t.test("valid token and active account reach RxNorm search", async () => {
      accountStatus = "active";
      databaseTokenVersion = 7;
      rxNormFetchCalls = 0;

      const result = await requestLocalServer(
        baseUrl,
        "/api/drugs/search?q=aspirin",
        makeToken(7)
      );

      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.equal(result.body.success, true);
      assert.equal(result.body.source, "RxNorm");
      assert.equal(result.body.count, 1);
      assert.equal(result.body.results[0].rxcui, "1191");
      assert.equal(rxNormFetchCalls, 1);
    });

    await t.test("pending account is rejected before RxNorm access", async () => {
      accountStatus = "pending";
      rxNormFetchCalls = 0;

      const result = await requestLocalServer(
        baseUrl,
        "/api/drugs/search?q=aspirin",
        makeToken(7)
      );

      assert.equal(result.status, 401, JSON.stringify(result.body));
      assert.equal(result.body.success, false);
      assert.equal(rxNormFetchCalls, 0);
    });

    await t.test("outdated token version is rejected", async () => {
      accountStatus = "active";
      databaseTokenVersion = 7;
      rxNormFetchCalls = 0;

      const result = await requestLocalServer(
        baseUrl,
        "/api/drugs/search?q=aspirin",
        makeToken(6)
      );

      assert.equal(result.status, 401, JSON.stringify(result.body));
      assert.equal(result.body.success, false);
      assert.equal(rxNormFetchCalls, 0);
    });
  } finally {
    if (server) {
      server.closeAllConnections();

      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    }

    pool.query = originalQuery;
    global.fetch = originalFetch;
  }
});