const SUPPORTED_REGULATORY_REGIONS = new Set(["India", "USA", "EU"]);

/**
 * Returns null when no region was supplied (legacy request compatibility),
 * the canonical region when supported, or false for an unsupported value.
 */
function normalizeRegulatoryRegion(region) {
  if (region === undefined || region === null || region === "") return null;
  if (typeof region !== "string") return false;
  const normalized = region.trim();
  return SUPPORTED_REGULATORY_REGIONS.has(normalized) ? normalized : false;
}

module.exports = {
  SUPPORTED_REGULATORY_REGIONS,
  normalizeRegulatoryRegion
};
