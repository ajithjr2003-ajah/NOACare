"use strict";
const { createDrugSearchRouter } = require("./drugSearchFactory.cjs");
module.exports = createDrugSearchRouter({
  express: require("express"),
  rateLimit: require("express-rate-limit"),
  authMiddleware: require("../middleware/authMiddleware"),
  fetchRxNormRequest: (...args) => globalThis.fetch(...args)
});
