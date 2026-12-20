'use strict';

// Creates a synthetic test account EXCLUSIVELY in the isolated Neon branch
// `noacare-ui-settings-validation`. Reuses strict endpoint hostname verification.
// If the account already exists, reports it without overwriting password or details.
// Never grants admin privileges or clinical authorization; never prints secrets.

const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { Client } = require('pg');
const { validateIsolatedTarget } = require('./validate-isolated-neon-003.cjs');
const { normalizePostgresConnectionString } = require('../config/db');

const SYNTHETIC_USER = Object.freeze({
  full_name: 'NOACare Synthetic Tester',
  professional_email: 'baeeboo412@gmail.com',
  username: 'noacaretest01',
  professional_role: 'pharmacist',
  hospital_or_organization: 'NOACare Test Institution',
  registration_number: 'SYN-TEST-001',
  country: 'India',
  account_status: 'active',
});

function failClosed(message) {
  console.error(`[FAIL-CLOSED] ${message}`);
  process.exit(1);
}

function validatePassword(pw) {
  if (typeof pw !== 'string') return false;
  if (pw.length < 10) return false;
  if (Buffer.byteLength(pw, 'utf8') > 72) return false;
  return true;
}

async function main() {
  const check = validateIsolatedTarget(process.env);
  if (!check.ok) failClosed(check.reason);

  let password = process.env.NOACARE_SYNTHETIC_PASSWORD || '';
  let generated = false;
  if (!password) {
    password = `Noa!${crypto.randomBytes(12).toString('base64url')}`;
    generated = true;
  }
  if (!validatePassword(password)) {
    failClosed('Test password must be at least 10 characters and at most 72 UTF-8 bytes.');
  }

  const client = new Client({
    connectionString: normalizePostgresConnectionString(check.connectionString),
    enableChannelBinding: true,
  });

  try {
    await client.connect();
    const meta = await client.query('SELECT current_database() AS db');
    console.log(`Verified isolated endpoint host: ${check.target.host}`);
    console.log(`Connected database: ${meta.rows[0]?.db || 'unknown'}`);

    const existing = await client.query(
      `SELECT id, username, professional_email, professional_role, account_status, registration_number
       FROM public.healthcare_professionals
       WHERE LOWER(username) = $1 OR LOWER(professional_email) = $2
       LIMIT 1`,
      [SYNTHETIC_USER.username.toLowerCase(), SYNTHETIC_USER.professional_email.toLowerCase()]
    );

    if (existing.rowCount > 0) {
      const row = existing.rows[0];
      console.log('Account already exists — NO changes or overwrites performed:');
      console.log(`  - id: ${row.id}`);
      console.log(`  - username: ${row.username}`);
      console.log(`  - email: ${row.professional_email}`);
      console.log(`  - role: ${row.professional_role}`);
      console.log(`  - status: ${row.account_status}`);
      console.log(`  - registration_number: ${row.registration_number}`);
      console.log('Use your existing password or Forgot Password OTP to sign in.');
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const inserted = await client.query(
      `INSERT INTO public.healthcare_professionals (
         full_name,
         professional_email,
         username,
         password_hash,
         professional_role,
         hospital_or_organization,
         registration_number,
         country,
         account_status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, username, professional_email, professional_role, account_status, registration_number`,
      [
        SYNTHETIC_USER.full_name,
        SYNTHETIC_USER.professional_email,
        SYNTHETIC_USER.username,
        passwordHash,
        SYNTHETIC_USER.professional_role,
        SYNTHETIC_USER.hospital_or_organization,
        SYNTHETIC_USER.registration_number,
        SYNTHETIC_USER.country,
        SYNTHETIC_USER.account_status,
      ]
    );

    const row = inserted.rows[0];
    console.log('\nSynthetic test account created in ISOLATED validation DB:');
    console.log(`  - id: ${row.id}`);
    console.log(`  - full_name: ${SYNTHETIC_USER.full_name}`);
    console.log(`  - username: ${row.username}`);
    console.log(`  - email: ${row.professional_email}`);
    console.log(`  - role: ${row.professional_role} (synthetic, non-admin)`);
    console.log(`  - registration_number: ${row.registration_number}`);
    console.log(`  - account_status: ${row.account_status}`);
    if (generated) {
      console.log(`  - generated password (local terminal only): ${password}`);
    } else {
      console.log('  - password: [using the password you entered privately]');
    }
    console.log('\nSign in at http://localhost:5173/ with:');
    console.log(`  Username or email: ${row.username}  (or ${row.professional_email})`);
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((err) => failClosed(err?.message || 'Unknown error'));
