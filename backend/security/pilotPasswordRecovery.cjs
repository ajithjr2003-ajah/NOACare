"use strict";
const crypto = require("node:crypto");
const TTL_MS = 15 * 60 * 1000;
const PATTERN = /^([0-9]{13})\.([a-f0-9]{32})\.([a-f0-9]{64})$/;
function mac(config, row, expiry, nonce, secret) {
  if (typeof secret !== "string" || !secret || typeof row?.password_hash !== "string" || !row.password_hash || !Number.isSafeInteger(Number(row.token_version ?? 0))) throw Error("Recovery configuration unavailable");
  return crypto.createHmac("sha256", secret).update(JSON.stringify(["NOACare/pilot-password-reset/v1", config.namespace, String(row.id), row.username, row.password_hash, Number(row.token_version ?? 0), expiry, nonce])).digest("hex");
}
function issue(config, row, secret, now = Date.now()) {
  const expiry = now + TTL_MS, nonce = crypto.randomBytes(16).toString("hex");
  return `${expiry}.${nonce}.${mac(config, row, expiry, nonce, secret)}`;
}
function valid(config, row, code, secret, now = Date.now()) {
  if (typeof code !== "string") return false;
  const match = PATTERN.exec(code);
  if (!match) return false;
  const expiry = Number(match[1]);
  if (expiry <= now || expiry > now + TTL_MS) return false;
  const expected = mac(config, row, expiry, match[2], secret);
  return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(match[3], "hex"));
}
function validPassword(value) { return typeof value === "string" && value.length >= 10 && Buffer.byteLength(value, "utf8") <= 72; }
module.exports = { TTL_MS, issue, valid, validPassword };
