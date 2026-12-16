const SAFE_NAME = /^[A-Za-z][A-Za-z0-9]{0,39}$/;
const SAFE_CODE = /^[A-Z0-9_]{1,32}$/;
const SAFE_EVENT = /^[A-Za-z0-9 _-]{1,60}:?$/;

function logSafeError(event, error) {
  const safeEvent =
    typeof event === "string" && SAFE_EVENT.test(event)
      ? event
      : "UNCLASSIFIED_ERROR";

  const safeName =
    typeof error?.name === "string" && SAFE_NAME.test(error.name)
      ? error.name
      : "Error";

  const safeCode =
    typeof error?.code === "string" && SAFE_CODE.test(error.code)
      ? error.code
      : "UNCLASSIFIED";

  console.error(`[NOACare] ${safeEvent}`, {
    name: safeName,
    code: safeCode
  });
}

module.exports = { logSafeError };