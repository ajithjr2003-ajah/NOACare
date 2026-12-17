const { logSafeError } = require("../security/safeLogger");

function createDrugSearchRouter({ express, rateLimit, authMiddleware, fetchRxNormRequest } = {}) {
  if (!express || typeof express.Router !== "function" || typeof rateLimit !== "function" || typeof authMiddleware !== "function" || typeof fetchRxNormRequest !== "function") throw new TypeError("Drug router dependencies required");
  const fetch = fetchRxNormRequest;

const medicineSearchLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many medicine searches. Please wait and try again." }
});

const medicineDetailsLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many medicine detail requests. Please wait and try again." }
});

const router = express.Router();

// All RxNorm endpoints require an authenticated, active professional.
router.use(authMiddleware);

// RxNorm medicine search
router.get("/search", medicineSearchLimiter, async (req, res) => {
  try {
    const query = String(req.query.q || "").trim();

    // Validate search input
    if (!query) {
      return res.status(400).json({
        success: false,
        message: "Please enter a medicine name."
      });
    }

    if (query.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Search term is too long."
      });
    }

    // Build RxNorm API URL
    const params = new URLSearchParams({
      term: query,
      maxEntries: "15",
      option: "1"
    });

    const apiUrl =
      `https://rxnav.nlm.nih.gov/REST/Prescribe/approximateTerm.json?${params}`;

    // Fetch results from RxNorm
    const response = await fetch(apiUrl, {
      signal: AbortSignal.timeout(8000)
    });

    if (!response.ok) {
      throw new Error(`RxNorm API returned ${response.status}`);
    }

    const data = await response.json();

    const candidates =
      data?.approximateGroup?.candidate || [];

    // Format medicine suggestions
    const medicines = candidates.map((item) => ({
      rxcui: item.rxcui,
      rxaui: item.rxaui || null,
      name: item.name,
      score: Number(item.score),
      rank: Number(item.rank),
      source: "RxNorm"
    }));

    return res.status(200).json({
      success: true,
      query,
      count: medicines.length,
      source: "RxNorm",
      results: medicines
    });

  } catch (error) {
    // Keep technical details in the server terminal only
    logSafeError("Drug search error:", error);

    return res.status(502).json({
      success: false,
      message: "Medicine search is temporarily unavailable."
    });
  }
});

// Get detailed information about a selected RxNorm medicine
router.get("/:rxcui/details", medicineDetailsLimiter, async (req, res) => {
  try {
    const rxcui = String(req.params.rxcui || "").trim();

    // Validate RxCUI
    if (!/^\d+$/.test(rxcui)) {
      return res.status(400).json({
        success: false,
        message: "Invalid RxNorm identifier."
      });
    }

    // Step 1: Retrieve the selected concept properties
    const propertiesUrl =
      `https://rxnav.nlm.nih.gov/REST/rxcui/${rxcui}/properties.json`;

    const propertiesResponse = await fetch(propertiesUrl, {
      signal: AbortSignal.timeout(8000)
    });

    if (!propertiesResponse.ok) {
      throw new Error(
        `RxNorm properties API returned ${propertiesResponse.status}`
      );
    }

    const propertiesData = await propertiesResponse.json();
    const properties = propertiesData?.properties;

    if (!properties) {
      return res.status(404).json({
        success: false,
        message: "Medicine concept not found in the active RxNorm dataset."
      });
    }

    // Step 2: Retrieve related ingredient concepts
    const params = new URLSearchParams({
  tty: "IN MIN PIN SCD SBD"
});

    const relatedUrl =
      `https://rxnav.nlm.nih.gov/REST/rxcui/${rxcui}/related.json?${params}`;

    const relatedResponse = await fetch(relatedUrl, {
      signal: AbortSignal.timeout(8000)
    });

    if (!relatedResponse.ok) {
      throw new Error(
        `RxNorm related API returned ${relatedResponse.status}`
      );
    }

    const relatedData = await relatedResponse.json();

    // Step 3: Organize related concepts by RxNorm type
    const conceptGroups =
      relatedData?.relatedGroup?.conceptGroup || [];

    const relatedConcepts = {};

    for (const group of conceptGroups) {
      const type = group.tty;

      const concepts = group.conceptProperties || [];

      relatedConcepts[type] = concepts.map((concept) => ({
        rxcui: concept.rxcui,
        name: concept.name,
        type: concept.tty,
        synonym: concept.synonym || null
      }));
    }

    // Extract ingredient concepts for interaction screening
    const ingredients = relatedConcepts.IN || [];

    const ingredientResolutionStatus =
      ingredients.length > 0
        ? "resolved"
        : "unavailable";

    // Step 4: Return structured medicine information
    return res.status(200).json({
      success: true,


      medicine: {
        rxcui: properties.rxcui,
        name: properties.name,
        type: properties.tty,
        synonym: properties.synonym || null
      },

      ingredients,
      ingredientResolutionStatus,
      relatedConcepts,

      source: "RxNorm",
      note:
        "Related concepts are grouped by RxNorm term type. " +
        "They must be interpreted according to the selected concept; " +
        "not every related concept is an ingredient of the selected medicine."
    });

  } catch (error) {
    logSafeError("Drug details error:", error);

    return res.status(502).json({
      success: false,
      message: "Medicine details are temporarily unavailable."
    });
  }
});

// Get structured product details and resolve active ingredients conservatively.
// RxNorm history-status may omit ingredientAndStrength for some concepts, so
// related.json is used as a fallback. A display-name guess is never used.
router.get("/:rxcui/product-details", medicineDetailsLimiter, async (req, res) => {
  try {
    const rxcui = String(req.params.rxcui || "").trim();

    if (!/^\d+$/.test(rxcui)) {
      return res.status(400).json({
        success: false,
        message: "Invalid RxNorm identifier."
      });
    }

    const fetchRxNorm = (url) => fetch(url, { signal: AbortSignal.timeout(8000) });
    const historyUrl =
      `https://rxnav.nlm.nih.gov/REST/rxcui/${rxcui}/historystatus.json`;
    const historyResponse = await fetchRxNorm(historyUrl);

    if (!historyResponse.ok) {
      throw new Error(`RxNorm history API returned ${historyResponse.status}`);
    }

    const historyData = await historyResponse.json();
    const history = historyData?.rxcuiStatusHistory;
    const attributes = history?.attributes;

    if (!attributes?.rxcui || !attributes?.name) {
      return res.status(404).json({
        success: false,
        message: "Product information not found in RxNorm."
      });
    }

    const metadata = history.metaData || {};
    const features = history.definitionalFeatures || {};
    const ingredientAndStrength = Array.isArray(features.ingredientAndStrength)
      ? features.ingredientAndStrength
      : [];

    let ingredients = ingredientAndStrength
      .map((item) => ({
        rxcui: item.activeIngredientRxcui || item.baseRxcui || null,
        name: item.activeIngredientName || item.baseName || null,
        strength: {
          numeratorValue: item.numeratorValue != null ? Number(item.numeratorValue) : null,
          numeratorUnit: item.numeratorUnit || null,
          denominatorValue: item.denominatorValue != null ? Number(item.denominatorValue) : null,
          denominatorUnit: item.denominatorUnit || null
        }
      }))
      .filter((item) => item.rxcui && item.name);

    let ingredientResolutionMethod = ingredients.length
      ? "product_ingredient_and_strength"
      : "not_resolved";

    // An RxNorm ingredient concept (TTY=IN) is itself the active ingredient.
    if (!ingredients.length && attributes.tty === "IN") {
      ingredients = [{
        rxcui: attributes.rxcui,
        name: attributes.name,
        strength: null
      }];
      ingredientResolutionMethod = "selected_concept_is_ingredient";
    }

    // Fallback: query RxNorm's explicit ingredient relationships.
    // Do not infer ingredients from a brand or product display name.
    if (!ingredients.length && attributes.tty !== "IN") {
      const relatedUrl =
        `https://rxnav.nlm.nih.gov/REST/rxcui/${rxcui}/related.json?tty=IN`;
      const relatedResponse = await fetchRxNorm(relatedUrl);

      if (relatedResponse.ok) {
        const relatedData = await relatedResponse.json();
        const groups = Array.isArray(relatedData?.relatedGroup?.conceptGroup)
          ? relatedData.relatedGroup.conceptGroup
          : [];

        ingredients = groups
          .flatMap((group) => Array.isArray(group.conceptProperties) ? group.conceptProperties : [])
          .filter((concept) => concept?.rxcui && concept?.name && concept.tty === "IN")
          .map((concept) => ({
            rxcui: concept.rxcui,
            name: concept.name,
            strength: null
          }));

        if (ingredients.length) {
          ingredientResolutionMethod = "related_ingredient_concepts";
        }
      }
    }

    // Deduplicate by ingredient RxCUI while preserving the first structured entry.
    const seenIngredients = new Set();
    ingredients = ingredients.filter((ingredient) => {
      const key = String(ingredient.rxcui);
      if (seenIngredients.has(key)) return false;
      seenIngredients.add(key);
      return true;
    });

    const ingredientResolutionStatus =
      ingredients.length > 0 ? "resolved" : "unavailable";

    const doseForms = Array.isArray(features.doseFormConcept)
      ? features.doseFormConcept
      : [];
    const dosageForms = doseForms
      .map((item) => ({
        rxcui: item.doseFormRxcui || null,
        name: item.doseFormName || null
      }))
      .filter((item) => item.rxcui || item.name);

    return res.status(200).json({
      success: true,
      product: {
        rxcui: attributes.rxcui,
        name: attributes.name,
        type: attributes.tty,
        status: metadata.status || null,
        isCurrent: metadata.isCurrent === "YES",
        isBranded: attributes.isBranded === "YES",
        isMultipleIngredient: attributes.isMultipleIngredient === "YES",
        ingredients,
        ingredientResolutionStatus,
        ingredientResolutionMethod,
        dosageForms,
        dosageFormGroups: (Array.isArray(features.doseFormGroupConcept)
          ? features.doseFormGroupConcept
          : []).map((item) => ({
            rxcui: item.doseFormGroupRxcui || null,
            name: item.doseFormGroupName || null
          }))
      },
      source: "RxNorm",
      note: "RxNorm terminology status does not establish current marketing or regulatory approval in a country. Ingredient resolution is based on explicit RxNorm ingredient concepts; unresolved products require manual verification."
    });
  } catch (error) {
    logSafeError("Product details error:", error);
    return res.status(502).json({
      success: false,
      message: "Medicine details are temporarily unavailable."
    });
  }
});

return router;
}

module.exports = { createDrugSearchRouter };
