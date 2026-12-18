"use strict";

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

function isSecureCookieEnvironment(env = process.env) {
  if (env.NOACARE_TEST_MODE === "true") return false;
  return env.NODE_ENV === "production" || env.COOKIE_SECURE === "true";
}

function getSessionCookieName(env = process.env) {
  return isSecureCookieEnvironment(env)
    ? "__Host-noacare_session"
    : "noacare_session";
}

function getCsrfCookieName(env = process.env) {
  return isSecureCookieEnvironment(env)
    ? "__Host-noacare_csrf"
    : "noacare_csrf";
}

function getSessionCookieOptions(env = process.env) {
  return {
    httpOnly: true,
    secure: isSecureCookieEnvironment(env),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_MS
  };
}

function getCsrfCookieOptions(env = process.env) {
  return {
    httpOnly: false,
    secure: isSecureCookieEnvironment(env),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_MS
  };
}

// The JWT lifetime is unchanged. Only opt-in ordinary-user cookies persist.
function getLoginSessionCookieOptions(remember, isPilotOwner, env = process.env) {
  const options = getSessionCookieOptions(env);
  if (remember !== true || isPilotOwner === true) delete options.maxAge;
  return options;
}

// clearCookie must use the same scope/security attributes as the cookie,
// but must not include maxAge or expires.
function getSessionCookieClearOptions(env = process.env) {
  const { maxAge, expires, ...options } = getSessionCookieOptions(env);
  return options;
}

function getCsrfCookieClearOptions(env = process.env) {
  const { maxAge, expires, ...options } = getCsrfCookieOptions(env);
  return options;
}

function parseCookies(header) {
  const cookies = Object.create(null);

  if (typeof header !== "string" || header.length === 0) {
    return cookies;
  }

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator <= 0) continue;

    const name = part.slice(0, separator).trim();
    const rawValue = part.slice(separator + 1).trim();

    if (!name) continue;

    let value;
    try {
      value = decodeURIComponent(rawValue);
    } catch {
      value = null;
    }

    if (Object.prototype.hasOwnProperty.call(cookies, name)) {
      cookies[name] = null;
    } else {
      cookies[name] = value;
    }
  }

  return cookies;
}

function getRequestCookie(req, name) {
  if (!req || typeof name !== "string" || !name) return null;

  const cookies = parseCookies(req.headers?.cookie);
  const value = cookies[name];

  return typeof value === "string" ? value : null;
}

module.exports = {
  SESSION_TTL_MS,
  isSecureCookieEnvironment,
  getSessionCookieName,
  getCsrfCookieName,
  getSessionCookieOptions,
  getLoginSessionCookieOptions,
  getCsrfCookieOptions,
  getSessionCookieClearOptions,
  getCsrfCookieClearOptions,
  parseCookies,
  getRequestCookie
};