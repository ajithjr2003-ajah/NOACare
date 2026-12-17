require("dotenv").config();
const pool = require("./config/db");

async function inspect() {
  try {
    const result = await pool.query(`
      SELECT column_name, data_type, column_default
      FROM information_schema.columns
      WHERE table_name = 'healthcare_professionals'
        AND column_name = 'account_status'
    `);

    console.log("ACCOUNT STATUS COLUMN:");
    console.log(result.rows);

    const constraints = await pool.query(`
      SELECT conname, pg_get_constraintdef(oid) AS definition
      FROM pg_constraint
      WHERE conrelid = 'healthcare_professionals'::regclass
        AND contype = 'c'
    `);

    console.log("CHECK CONSTRAINTS:");
    console.log(constraints.rows);
  } catch (error) {
    console.error("DATABASE ERROR:", error.message);
  } finally {
    await pool.end();
  }
}

inspect();
