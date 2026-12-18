"use strict";

function getAllowedOrigins(env = process.env) {
  const configuredOrigins = [
    env.FRONTEND_URL,
    ...(env.FRONTEND_URLS || "").split(","),
  ];

  return new Set(
    configuredOrigins
      .filter((origin) => typeof origin === "string")
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0)
  );
}

function isOriginAllowed(origin, env = process.env) {
  // Preserve support for non-browser clients without an Origin header.
  if (!origin) {
    return true;
  }

  return getAllowedOrigins(env).has(origin);
}

module.exports = {
  getAllowedOrigins,
  isOriginAllowed,
};