"use strict";
// OWASP REST Security: prohibit compliant private and shared HTTP caches
// from retaining API responses. This does not clear application storage.
module.exports = function apiNoStore(_req, res, next) {
  res.setHeader("Cache-Control", "no-store");
  next();
};
