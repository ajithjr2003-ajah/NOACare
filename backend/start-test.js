
const path = require("path");
const dotenv = require("dotenv");

// Explicitly load the isolated test environment.
const result = dotenv.config({
  path: path.join(__dirname, ".env.test"),
  override: true,
});

if (result.error) {
  console.error("TEST STARTUP FAILED: .env.test could not be loaded.");
  process.exit(1);
}

// Activate database safety checks before importing the server.
process.env.NOACARE_TEST_MODE = "true";

if (
  process.env.DB_NAME !== "noacare_test" ||
  process.env.DB_HOST !== "localhost" ||
  Number(process.env.DB_PORT) !== 5433 ||
  process.env.DATABASE_URL?.trim()
) {
  console.error("TEST STARTUP BLOCKED: Unsafe database configuration.");
  process.exit(1);
}

console.log("NOACare TEST MODE");
console.log("Target database: noacare_test");
console.log("Target PostgreSQL: localhost:5433");
console.log("Backend port:", process.env.PORT);

require("./server");
