"use strict";

const net = require("node:net");

const SAFE_NAMED_SUBNETS = new Set(["loopback", "linklocal", "uniquelocal"]);
const MAX_TRUSTED_HOPS = 5;

function isValidIpOrCidr(token) {
  if (!token) return false;
  if (net.isIP(token) !== 0) return true;

  const parts = token.split("/");
  if (parts.length !== 2) return false;

  const [ip, prefixText] = parts;
  const ipVersion = net.isIP(ip);
  if (ipVersion === 0 || !/^\d+$/.test(prefixText)) return false;

  const prefix = Number(prefixText);
  const maxPrefix = ipVersion === 4 ? 32 : 128;
  return Number.isInteger(prefix) && prefix >= 0 && prefix <= maxPrefix;
}

/**
 * Resolve Express `trust proxy` safely from environment configuration.
 *
 * Rejects wildcard/unbounded values ("true", "all", "*") so clients cannot
 * spoof arbitrary X-Forwarded-For headers to bypass IP rate limiters.
 *
 * Defaults:
 * - Production: 1 hop (e.g. Render reverse proxy; set TRUST_PROXY=2 when fronted
 *   by both Cloudflare Pages proxy and Render).
 * - Non-production / test: false (direct loopback).
 */
function resolveTrustProxySetting(env = process.env) {
  const raw = env.TRUST_PROXY;

  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return env.NODE_ENV === "production" ? 1 : false;
  }

  const trimmed = String(raw).trim();
  const lower = trimmed.toLowerCase();

  if (["true", "all", "*"].includes(lower)) {
    throw new Error(
      "SECURITY CONFIGURATION ERROR: TRUST_PROXY must not be 'true', 'all', or '*'. Specify an exact hop count (1-5), 'false', or explicit trusted subnets."
    );
  }

  if (lower === "false" || lower === "0") {
    return false;
  }

  if (/^\d+$/.test(trimmed)) {
    const hops = Number.parseInt(trimmed, 10);
    if (hops >= 1 && hops <= MAX_TRUSTED_HOPS) {
      return hops;
    }
    throw new Error(
      `SECURITY CONFIGURATION ERROR: TRUST_PROXY hop count must be between 1 and ${MAX_TRUSTED_HOPS}.`
    );
  }

  const entries = trimmed
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (
    entries.length > 0 &&
    entries.every((entry) => SAFE_NAMED_SUBNETS.has(entry.toLowerCase()) || isValidIpOrCidr(entry))
  ) {
    const normalized = entries.map((entry) =>
      SAFE_NAMED_SUBNETS.has(entry.toLowerCase()) ? entry.toLowerCase() : entry
    );
    return normalized.length === 1 ? normalized[0] : normalized;
  }

  throw new Error(
    "SECURITY CONFIGURATION ERROR: TRUST_PROXY contains an invalid value."
  );
}

module.exports = {
  MAX_TRUSTED_HOPS,
  SAFE_NAMED_SUBNETS,
  resolveTrustProxySetting,
};
