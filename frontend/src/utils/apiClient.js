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

export function bootstrapCsrf(apiBaseUrl = "/api") {
  // React StrictMode can mount effects twice in development. Share one
  // in-flight bootstrap so parallel requests cannot rotate the cookie twice.
  if (csrfBootstrapPromise) return csrfBootstrapPromise;

  csrfBootstrapPromise = (async () => {
    const response = await fetch(`${apiBaseUrl}/auth/csrf`, {
      method: "GET",
      credentials: "include",
      cache: "no-store"
    }).catch(() => { throw new Error("Cannot reach the NOACare security service. Start the backend and check the frontend API proxy, then retry."); });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.csrfToken !== "string" || !data.csrfToken) {
      throw new Error(data.message || "Security service unavailable (HTTP " + response.status + "). Verify the local backend and API proxy, then retry.");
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

  return fetch(url, {
    ...options,
    method,
    headers,
    credentials: "include",
    cache: "no-store"
  });
}
