const ALLOWED_DECISIONS = new Set(["approve", "reject"]);

function validateDecisionInput(body) {
  const decision = typeof body?.decision === "string"
    ? body.decision.trim().toLowerCase()
    : "";
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

  if (!ALLOWED_DECISIONS.has(decision)) {
    return { valid: false, code: "INVALID_DECISION" };
  }

  if (reason.length < 10 || reason.length > 1000) {
    return { valid: false, code: "INVALID_REVIEW_REASON" };
  }

  return {
    valid: true,
    decision,
    reason,
    accountStatus: decision === "approve" ? "active" : "suspended",
  };
}

module.exports = { validateDecisionInput };
