
require("dotenv").config();

const pool = require("./config/db");

async function checkDatabase() {
  try {
    const tables = [
      "healthcare_professionals",
      "patients",
      "assessments",
      "assessment_amendments"
    ];

    console.log("\nNOACare NEON DATABASE INVENTORY\n");

    for (const table of tables) {
      const exists = await pool.query(
        "SELECT to_regclass($1) AS table_name",
        [`public.${table}`]
      );

      if (exists.rows[0].table_name) {
        const count = await pool.query(
          `SELECT COUNT(*)::int AS total FROM public.${table}`
        );

        console.log(
          `${table}: EXISTS | Records: ${count.rows[0].total}`
        );
      } else {
        console.log(`${table}: NOT FOUND`);
      }
    }

    const identity = await pool.query(`
      SELECT
        current_database() AS database_name,
        current_user AS database_user,
        inet_server_port() AS server_port
    `);

    console.log("\nCONNECTED DATABASE:");
    console.table(identity.rows);

  } catch (error) {
    console.error("Database inventory failed:", error.message);
  } finally {
    await pool.end();
  }
}

checkDatabase();
