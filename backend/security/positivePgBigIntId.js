"use strict";

const MAX_POSTGRES_BIGINT = 9223372036854775807n;

function normalizePositivePgBigIntId(value) {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }

  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    return null;
  }

  const normalized = String(value);

  // PostgreSQL IDs are canonical decimal strings without leading zeros.
  if (!/^[1-9]\d*$/.test(normalized)) {
    return null;
  }

  try {
    const parsed = BigInt(normalized);
    if (parsed <= 0n || parsed > MAX_POSTGRES_BIGINT) return null;
  } catch {
    return null;
  }

  return normalized;
}

module.exports = { normalizePositivePgBigIntId };