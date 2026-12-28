/**
 * Same-origin cookie-authenticated API client. The CSRF token is held only
 * in module memory and is never persisted to browser storage.
 */
let csrfToken = null;
let csrfBootstrapPromise = null;

const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function setCsrfToken(value) {
  csrfToken = typeof value === "string" && value.trim() ? value : null;
}

export function clearCsrfToken() {
  csrfToken = null;
}

const isProductionBuild = Boolean(import.meta?.env?.PROD);

function securityServiceErrorMessage(status = null) {
  if (isProductionBuild) {
    if (status === 502 || status === 503 || status === 504) {
      return `The NOACare security service is temporarily unavailable (HTTP ${status}). The server may be restarting or busy. Please try again shortly.`;
    }
    return status
      ? `The NOACare security service is temporarily unavailable (HTTP ${status}). Please try again shortly. If the issue persists, contact NOACare Support.`
      : "The NOACare security service is temporarily unavailable. Check your connection and try again shortly. If the issue persists, contact NOACare Support.";
  }
  return status
    ? `Security service unavailable (HTTP ${status}). Verify the local backend and API proxy, then retry.`
    : "Cannot reach the NOACare security service. Start the backend and check the frontend API proxy, then retry.";
}

function requestNetworkErrorMessage(error) {
  const isTimeout = error?.name === "AbortError" || error?.name === "TimeoutError";
  if (isProductionBuild) {
    return isTimeout
      ? "The request to NOACare timed out. Please check your connection and try again."
      : "Unable to reach the NOACare service. Please check your connection and try again.";
  }
  return isTimeout
    ? "Local API request timed out. Check the backend server and retry."
    : "Cannot reach the local API server. Ensure the backend is running and check the Vite proxy.";
}

export function bootstrapCsrf(apiBaseUrl = "/api") {
  // React StrictMode can mount effects twice in development. Share one
  // in-flight bootstrap so parallel requests cannot rotate the cookie twice.
  if (csrfBootstrapPromise) return csrfBootstrapPromise;

  csrfBootstrapPromise = (async () => {
    const response = await fetch(`${apiBaseUrl}/auth/csrf`, {
      method: "GET",
      credentials: "include",
      cache: "no-store"
    }).catch(() => { throw new Error(securityServiceErrorMessage()); });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.csrfToken !== "string" || !data.csrfToken) {
      throw new Error(data.message || securityServiceErrorMessage(response.status));
    }
    setCsrfToken(data.csrfToken);
    return data.csrfToken;
  })().finally(() => {
    csrfBootstrapPromise = null;
  });

  return csrfBootstrapPromise;
}

export async function apiFetch(url, options = {}) {
  const method = String(options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});

  if (unsafeMethods.has(method)) {
    if (!csrfToken) {
      throw new Error("Security token is unavailable. Reload NOACare and try again.");
    }
    headers.set("X-CSRF-Token", csrfToken);
  }

  try {
    return await fetch(url, {
      ...options,
      method,
      headers,
      credentials: "include",
      cache: "no-store"
    });
  } catch (error) {
    throw new Error(requestNetworkErrorMessage(error), { cause: error });
  }
}
