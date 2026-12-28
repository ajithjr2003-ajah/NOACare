/**
 * Same-origin cookie-authenticated API client. The CSRF token is held only
 * in module memory and is never persisted to browser storage.
 */
let csrfToken = null;
let csrfBootstrapPromise = null;

const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const safeRetryMethods = new Set(["GET", "HEAD"]);
const retryableStatuses = new Set([429, 502, 503, 504]);
const MAX_SAFE_RETRIES = 2;
const BASE_RETRY_DELAY_MS = 600;
const MAX_RETRY_DELAY_MS = 10000;

export function setCsrfToken(value) {
  csrfToken = typeof value === "string" && value.trim() ? value : null;
}

export function clearCsrfToken() {
  csrfToken = null;
}

const isProductionBuild = Boolean(import.meta?.env?.PROD);

export function parseRetryAfterMs(headerValue) {
  if (typeof headerValue !== "string" || !headerValue.trim()) return null;
  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return seconds * 1000;
    }
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const delta = dateMs - Date.now();
    return delta >= 0 ? delta : 0;
  }
  return null;
}

function computeBackoffMs(attempt, retryAfterMs = null, randomFn = Math.random) {
  if (retryAfterMs !== null) return retryAfterMs;
  const exp = BASE_RETRY_DELAY_MS * (2 ** attempt);
  const jitter = Math.floor(Math.max(0, Math.min(1, randomFn())) * 250);
  return Math.min(exp + jitter, MAX_RETRY_DELAY_MS);
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function securityServiceErrorMessage(status = null) {
  if (isProductionBuild) {
    if (status === 429) {
      return "The NOACare service is temporarily busy (HTTP 429). Please wait a moment and try again.";
    }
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

async function fetchWithSafeRetry(url, init, method, { maxRetries = MAX_SAFE_RETRIES, sleep = delay } = {}) {
  const canRetry = safeRetryMethods.has(method);
  const attempts = canRetry ? maxRetries : 0;

  for (let attempt = 0; attempt <= attempts; attempt += 1) {
    const response = await fetch(url, init);
    if (!canRetry || !retryableStatuses.has(response.status) || attempt === attempts) {
      return response;
    }
    const retryAfterMs = parseRetryAfterMs(response.headers?.get?.("Retry-After") ?? null);
    if (retryAfterMs !== null && retryAfterMs > MAX_RETRY_DELAY_MS) {
      return response;
    }
    const waitMs = computeBackoffMs(attempt, retryAfterMs);
    await sleep(waitMs);
  }
  throw new Error("Request retry loop exited unexpectedly.");
}

export function bootstrapCsrf(apiBaseUrl = "/api", retryOptions = undefined) {
  // React StrictMode can mount effects twice in development. Share one
  // in-flight bootstrap so parallel requests cannot rotate the cookie twice.
  if (csrfBootstrapPromise) return csrfBootstrapPromise;

  csrfBootstrapPromise = (async () => {
    const response = await fetchWithSafeRetry(
      `${apiBaseUrl}/auth/csrf`,
      {
        method: "GET",
        credentials: "include",
        cache: "no-store"
      },
      "GET",
      retryOptions
    ).catch(() => { throw new Error(securityServiceErrorMessage()); });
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

export async function parseApiResponseJson(response) {
  const contentType = String(response?.headers?.get?.("content-type") || "").toLowerCase();
  const isJsonLike = contentType.includes("application/json") || contentType.includes("+json");
  let rawText;
  try {
    rawText = await response.text();
  } catch (error) {
    throw new Error(requestNetworkErrorMessage(error), { cause: error });
  }

  if (rawText.trim()) {
    try {
      return JSON.parse(rawText);
    } catch (error) {
      if (!response.ok) {
        const status = Number(response.status) || null;
        if (status === 429) {
          const retryMs = parseRetryAfterMs(response.headers?.get?.("Retry-After") ?? null);
          const waitHint = retryMs !== null && retryMs > 0
            ? ` Please wait ${Math.max(1, Math.ceil(retryMs / 1000))} seconds and try again.`
            : " Please wait a moment and try again.";
          throw new Error(`The NOACare server is temporarily busy (HTTP 429).${waitHint}`, { cause: error });
        }
        if (status === 502 || status === 503 || status === 504) {
          throw new Error(`The NOACare server is temporarily unavailable (HTTP ${status}). The server may be restarting or busy. Please try again shortly.`, { cause: error });
        }
        if (!isJsonLike && status) {
          throw new Error(`The NOACare server returned an unreadable error response (HTTP ${status}). Please try again shortly.`, { cause: error });
        }
      }
      throw new Error("Invalid response from NOACare server.", { cause: error });
    }
  }

  if (!response.ok) {
    const status = Number(response.status) || null;
    if (status === 429) {
      throw new Error("The NOACare server is temporarily busy (HTTP 429). Please wait a moment and try again.");
    }
    if (status === 502 || status === 503 || status === 504) {
      throw new Error(`The NOACare server is temporarily unavailable (HTTP ${status}). The server may be restarting or busy. Please try again shortly.`);
    }
    throw new Error(status ? `The NOACare server returned an empty error response (HTTP ${status}). Please try again shortly.` : "Invalid response from NOACare server.");
  }

  throw new Error("Invalid response from NOACare server.");
}

export async function apiFetch(url, options = {}) {
  const { retryOptions, ...fetchOptions } = options;
  const method = String(fetchOptions.method || "GET").toUpperCase();
  const headers = new Headers(fetchOptions.headers || {});

  if (unsafeMethods.has(method)) {
    if (!csrfToken) {
      throw new Error("Security token is unavailable. Reload NOACare and try again.");
    }
    headers.set("X-CSRF-Token", csrfToken);
  }

  try {
    return await fetchWithSafeRetry(
      url,
      {
        ...fetchOptions,
        method,
        headers,
        credentials: "include",
        cache: "no-store"
      },
      method,
      retryOptions
    );
  } catch (error) {
    throw new Error(requestNetworkErrorMessage(error), { cause: error });
  }
}
