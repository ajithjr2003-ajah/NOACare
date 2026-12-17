const test = require("node:test");
const assert = require("node:assert/strict");
const { createGracefulShutdown } = require("../security/gracefulShutdown");

function createHarness(options = {}) {
  const calls = [];
  let timerCallback = null;

  const server = {
    close(callback) {
      calls.push("server.close");
      if (options.closeThrows) {
        throw new Error("synthetic close failure");
      }
      if (options.closeCallback) {
        options.closeCallback(callback);
      } else {
        callback(options.closeError || null);
      }
    },
    closeAllConnections() {
      calls.push("server.closeAllConnections");
    }
  };

  const pool = {
    async end() {
      calls.push("pool.end");
      if (options.poolEnd) {
        return options.poolEnd();
      }
    }
  };

  const shutdown = createGracefulShutdown({
    server,
    pool,
    timeoutMs: 10000,
    onLog: (message) => calls.push(`log:${message}`),
    onError: (event) => calls.push(`error:${event}`),
    exit: (code) => calls.push(`exit:${code}`),
    schedule: (callback) => {
      timerCallback = callback;
      return "fake-timer";
    },
    cancel: (timer) => calls.push(`cancel:${timer}`)
  });

  return {
    calls,
    server,
    pool,
    shutdown,
    fireTimeout: () => timerCallback()
  };
}

test("graceful shutdown closes HTTP server and pool before successful exit", async () => {
  const harness = createHarness();

  const result = await harness.shutdown("SIGTERM");

  assert.equal(result, 0);
  assert.ok(harness.calls.indexOf("server.close") >= 0);
  assert.ok(harness.calls.indexOf("pool.end") > harness.calls.indexOf("server.close"));
  assert.ok(harness.calls.includes("exit:0"));
  assert.ok(!harness.calls.includes("server.closeAllConnections"));
});

test("repeated shutdown signals do not duplicate server or pool closure", async () => {
  const harness = createHarness();

  const first = harness.shutdown("SIGINT");
  const second = harness.shutdown("SIGTERM");

  assert.equal(first, second);

  await first;

  assert.equal(harness.calls.filter((item) => item === "server.close").length, 1);
  assert.equal(harness.calls.filter((item) => item === "pool.end").length, 1);
  assert.equal(harness.calls.filter((item) => item === "exit:0").length, 1);
});

test("shutdown timeout force-closes remaining HTTP connections and exits nonzero", async () => {
  const harness = createHarness({
    closeCallback: () => {}
  });

  void harness.shutdown("SIGTERM");
  harness.fireTimeout();

  assert.ok(harness.calls.includes("server.closeAllConnections"));
  assert.ok(harness.calls.includes("pool.end"));
  assert.ok(harness.calls.includes("exit:1"));
});

test("pool shutdown failure produces nonzero exit", async () => {
  const harness = createHarness({
    poolEnd: async () => {
      throw new Error("synthetic pool shutdown failure");
    }
  });

  const result = await harness.shutdown("SIGINT");

  assert.equal(result, 1);
  assert.ok(harness.calls.includes("error:DATABASE POOL SHUTDOWN ERROR"));
  assert.ok(harness.calls.includes("exit:1"));
});

test("invalid shutdown configuration is rejected", () => {
  assert.throws(
    () => createGracefulShutdown({ server: {}, pool: {} }),
    /HTTP server/
  );

  assert.throws(
    () => createGracefulShutdown({
      server: { close() {} },
      pool: { end() {} },
      timeoutMs: 0
    }),
    /positive integer/
  );
});

test("HTTP close throwing is handled and pool closure is attempted", async () => {
  const harness = createHarness({ closeThrows: true });

  const result = await harness.shutdown("SIGTERM");

  assert.equal(result, 1);
  assert.ok(harness.calls.includes("server.close"));
  assert.ok(harness.calls.includes("pool.end"));
  assert.ok(harness.calls.includes("error:HTTP SERVER SHUTDOWN ERROR"));
  assert.ok(harness.calls.includes("exit:1"));
});

test("HTTP close callback error closes pool and produces nonzero exit", async () => {
  const harness = createHarness({
    closeError: new Error("synthetic HTTP close callback failure")
  });

  const result = await harness.shutdown("SIGINT");

  assert.equal(result, 1);
  assert.ok(harness.calls.includes("pool.end"));
  assert.ok(harness.calls.includes("error:HTTP SERVER SHUTDOWN ERROR"));
  assert.ok(harness.calls.includes("exit:1"));
});

test("signal registration installs one SIGINT and one SIGTERM handler", () => {
  const { registerShutdownSignals } = require("../security/gracefulShutdown");
  const listeners = new Map();
  const receivedSignals = [];

  const fakeProcess = {
    on(event, callback) {
      const current = listeners.get(event) || [];
      current.push(callback);
      listeners.set(event, current);
      return this;
    }
  };

  registerShutdownSignals({
    shutdown: (signal) => receivedSignals.push(signal),
    processObject: fakeProcess
  });

  assert.equal(listeners.get("SIGINT").length, 1);
  assert.equal(listeners.get("SIGTERM").length, 1);

  listeners.get("SIGINT")[0]();
  listeners.get("SIGTERM")[0]();

  assert.deepEqual(receivedSignals, ["SIGINT", "SIGTERM"]);
});