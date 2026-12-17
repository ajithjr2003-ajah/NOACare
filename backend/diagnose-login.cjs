
const fs = require("fs");
const dotenv = require("dotenv");

const fileEnv = dotenv.parse(fs.readFileSync(".env"));

for (const key of ["DB_USER", "DB_PASSWORD"]) {
  if (!process.env[key] && fileEnv[key]) {
    process.env[key] = fileEnv[key];
  }
}

const bcrypt = require("bcryptjs");
const readline = require("readline");
const pool = require("./config/db");

async function diagnose() {
  if (
    process.env.NOACARE_TEST_MODE !== "true" ||
    process.env.DB_NAME !== "noacare_test" ||
    Number(process.env.DB_PORT) !== 5433
  ) {
    throw new Error("Safety check failed. Refusing to run.");
  }

  const result = await pool.query(
    `SELECT id, username, password_hash, account_status
     FROM healthcare_professionals
     WHERE username = $1`,
    ["ajithjr7"]
  );

  if (result.rows.length === 0) {
    console.log("Account not found.");
    return;
  }

  const user = result.rows[0];

  console.log("Account found:", user.username);
  console.log("Account status:", user.account_status);
  console.log("Hash present:", Boolean(user.password_hash));
  console.log("Hash length:", user.password_hash?.length);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const password = await new Promise((resolve) => {
    rl.question("Enter password for local verification: ", resolve);
  });

  rl.close();

  const matches = await bcrypt.compare(
    password,
    user.password_hash
  );

  console.log("Bcrypt password match:", matches);
}

diagnose()
  .catch((error) => {
    console.error("Diagnostic error:", error.message);
  })
  .finally(async () => {
    await pool.end();
  });
