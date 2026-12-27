/**
 * NOACare 1.13 — Intelligent Indian Medication Search & Duplicate Detection.
 *
 * Reuses the single authoritative `MEDICATION_BRAND_SYNONYMS` map and
 * `INDIA_BRAND_REGISTRY` — zero duplicated drug rules. Never guesses the
 * active ingredient of an unverified or ambiguous brand name.
 */

import { MEDICATION_BRAND_SYNONYMS } from './indiaHybridDdiRegistry.mjs';
import { INDIA_BRAND_REGISTRY } from '../clinicalRules/indiaBrandRegistry.mjs';

function normalize(value) {
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function buildCatalog() {
  const entries = [];
  const seen = new Set();

  for (const [brand, ingredient] of Object.entries(MEDICATION_BRAND_SYNONYMS)) {
    const key = `syn:${brand}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      displayName: brand,
      normalizedQuery: normalize(brand),
      activeIngredient: ingredient,
      isCombination: ingredient.includes('_combo'),
      source: 'NOACare India Brand Synonym Registry',
      verified: true,
      requiresIngredientConfirmation: false,
    });
  }

  for (const brand of INDIA_BRAND_REGISTRY) {
    const key = `reg:${brand.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      displayName: brand.brandName,
      normalizedQuery: normalize(brand.brandName),
      activeIngredient: brand.ingredientKey,
      manufacturer: brand.manufacturer,
      formulation: brand.formulation,
      strengthsMg: brand.strengthsMg,
      isCombination: false,
      source: brand.applicableEvidence,
      verified: true,
      requiresIngredientConfirmation: false,
    });
  }

  return entries;
}

const CATALOG = buildCatalog();

export function searchIndianMedications(query, { limit = 8 } = {}) {
  const q = normalize(query);
  if (!q) return { query: '', matches: [], unknownRequiresReview: false };

  const scored = [];
  for (const entry of CATALOG) {
    let score = Infinity;
    if (entry.normalizedQuery === q || entry.activeIngredient === q) score = 0;
    else if (entry.normalizedQuery.startsWith(q) || entry.activeIngredient.startsWith(q)) score = 1;
    else if (entry.normalizedQuery.includes(q) || entry.activeIngredient.includes(q)) score = 2;
    else if (q.length >= 4) {
      const dBrand = levenshtein(q, entry.normalizedQuery);
      const dIng = levenshtein(q, entry.activeIngredient);
      const minD = Math.min(dBrand, dIng);
      if (minD <= 2) score = 3 + minD;
    }
    if (score < Infinity) scored.push({ ...entry, matchScore: score });
  }

  scored.sort((a, b) => a.matchScore - b.matchScore || a.displayName.localeCompare(b.displayName));
  const matches = scored.slice(0, Math.max(1, limit)).map(({ matchScore: _m, ...rest }) => rest);

  return {
    query: String(query ?? '').trim(),
    matches,
    unknownRequiresReview: matches.length === 0,
    note: matches.length === 0
      ? 'Not found in curated local Indian medication catalog. Never assume safe; confirm active ingredient independently.'
      : null,
  };
}

export function detectDuplicateActiveIngredients(medicationNames = []) {
  const byIngredient = new Map();
  for (const raw of Array.isArray(medicationNames) ? medicationNames : []) {
    const clean = normalize(raw);
    if (!clean) continue;
    const resolved = MEDICATION_BRAND_SYNONYMS[clean] || clean;
    if (!byIngredient.has(resolved)) byIngredient.set(resolved, []);
    byIngredient.get(resolved).push(String(raw).trim());
  }
  const duplicates = [];
  for (const [ingredient, names] of byIngredient.entries()) {
    if (names.length > 1) {
      duplicates.push({ ingredient, recordedEntries: names });
    }
  }
  return duplicates;
}
