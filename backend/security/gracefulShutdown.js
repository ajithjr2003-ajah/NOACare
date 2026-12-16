function createGracefulShutdown({
  server,
  pool,
  timeoutMs = 10000,
  onLog = () => {},
  onError = () => {},
  exit = (code) => process.exit(code),
  schedule = setTimeout,
  cancel = clearTimeout
}) {
  if (!server || typeof server.close !== "function") {
    throw new TypeError("A valid HTTP server is required.");
  }

  if (!pool || typeof pool.end !== "function") {
    throw new TypeError("A valid database pool is required.");
  }

  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
    throw new TypeError("Shutdown timeout must be a positive integer.");
  }

  let shutdownPromise = null;

  function shutdown(signal) {
    if (shutdownPromise) {
      return shutdownPromise;
    }

    let resolveShutdown;
    shutdownPromise = new Promise((resolve) => {
      resolveShutdown = resolve;
    });

    let finished = false;
    let poolEndStarted = false;

    const finish = (code) => {
      if (finished) return;

      finished = true;
      cancel(timer);
      exit(code);
      resolveShutdown(code);
    };

    const endPool = async () => {
      if (poolEndStarted) return;
      poolEndStarted = true;

      try {
        await pool.end();
        return true;
      } catch (error) {
        onError("DATABASE POOL SHUTDOWN ERROR", error);
        return false;
      }
    };

    onLog(`NOACare graceful shutdown started (${signal}).`);

    const timer = schedule(() => {
      if (finished) return;

      onLog("NOACare shutdown timeout reached; forcing connection closure.");

      try {
        if (typeof server.closeAllConnections === "function") {
          server.closeAllConnections();
        }
      } catch (error) {
        onError("HTTP CONNECTION FORCE-CLOSE ERROR", error);
      }

      if (!poolEndStarted) {
        void endPool();
      }

      finish(1);
    }, timeoutMs);

    try {
      server.close(async (error) => {
        if (finished) return;

        if (error) {
          onError("HTTP SERVER SHUTDOWN ERROR", error);
        }

        const poolClosed = await endPool();

        if (finished) return;

        if (poolClosed) {
          onLog("NOACare HTTP server and database pool closed.");
        }

        finish(error || !poolClosed ? 1 : 0);
      });
    } catch (error) {
      onError("HTTP SERVER SHUTDOWN ERROR", error);

      void endPool().then((poolClosed) => {
        if (!finished) {
          finish(poolClosed ? 1 : 1);
        }
      });
    }

    return shutdownPromise;
  }

  return shutdown;
}

function registerShutdownSignals({ shutdown, processObject = process }) {
  if (typeof shutdown !== "function") {
    throw new TypeError("A shutdown function is required.");
  }

  if (!processObject || typeof processObject.on !== "function") {
    throw new TypeError("A process-like event emitter is required.");
  }

  processObject.on("SIGINT", () => {
    void shutdown("SIGINT");
  });

  processObject.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

module.exports = {
  createGracefulShutdown,
  registerShutdownSignals
};