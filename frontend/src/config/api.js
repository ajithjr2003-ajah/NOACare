
/**
 * Shared API base URL.
 * Local development defaults to /api.
 * Vite proxies /api requests to the backend.
 */

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();

export const API_BASE_URL = (configuredApiUrl || '/api').replace(/\/+$/, '');
