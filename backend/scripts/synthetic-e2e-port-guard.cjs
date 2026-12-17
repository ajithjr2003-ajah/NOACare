"use strict";

const { createServer } = require("node:net");

/**
 * Reject occupied/unsupported API ports before the synthetic fixture is seeded.
 * This is a preflight check, not a port reservation: the child server must still
 * prove it has bound successfully before any HTTP request is sent.
 */
function assertSyntheticApiPortAvailable(port = 5001) {
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    return Promise.reject(new Error("Invalid synthetic API port."));
  }
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", () => reject(new Error(
      "Synthetic API loopback port is unavailable; the test fixture was not modified."
    )));
    probe.listen({ host: "127.0.0.1", port, exclusive: true }, () => {
      probe.close(error => {
        if (error) reject(new Error("Could not safely release the synthetic API port."));
        else resolve();
      });
    });
  });
}

module.exports = { assertSyntheticApiPortAvailable };
