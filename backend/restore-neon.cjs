require("dotenv").config();
const { spawnSync } = require("child_process");

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("ERROR: DATABASE_URL is missing.");
  process.exit(1);
}

const result = spawnSync(
  "C:\\Program Files\\PostgreSQL\\19\\bin\\pg_restore.exe",
  [
    "--verbose",
    "--no-owner",
    "--no-acl",
    "--schema=public",
    `--dbname=${connectionString}`,
    "E:\\NOACare\\noacare_schema.backup"
  ],
  { stdio: "inherit", windowsHide: true }
);

if (result.error) {
  console.error("Restore process error:", result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
