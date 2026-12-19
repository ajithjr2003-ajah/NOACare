'use strict';

/**
 * NOACare — Isolated Neon Branch Migration 002 Validation Script
 *
 * Reads EXCLUSIVELY from NOACARE_VALIDATION_DATABASE_URL.
 * NEVER falls back to DATABASE_URL.
 * NEVER prints credentials or full connection strings.
 * Fails closed unless the target endpoint is explicitly verified as non-production.
 *
 * Usage (from E:\NOACare\backend):
 *   node scripts/validate-isolated-neon-002.cjs
 *   node scripts/validate-isolated-neon-002.cjs --seed-user
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Client } = require('pg');
const bcrypt = require('bcryptjs');

const MIGRATION_002 = path.resolve(__dirname, '../migrations/002_settings_preferences_and_feedback.sql');
const ROLLBACK_002 = path.resolve(__dirname, '../migrations/002_settings_preferences_and_feedback_rollback.sql');

const EXPECTED_BRANCH = 'noacare-ui-settings-validation';
const EXPECTED_DATABASE = 'neondb';

function failClosed(message) {
  console.error(`[FAIL-CLOSED] ${message}`);
  process.exit(1);
}

function parseSafeHostname(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) return null;
    return {
      host: parsed.hostname.toLowerCase(),
      database: parsed.pathname.replace(/^\/+/, ''),
      port: parsed.port || '5432',
    };
  } catch {
    return null;
  }
}

function validateIsolatedTarget(env = process.env) {
  const valUrl = typeof env.NOACARE_VALIDATION_DATABASE_URL === 'string'
    ? env.NOACARE_VALIDATION_DATABASE_URL.trim()
    : '';
  if (!valUrl) {
    return {
      ok: false,
      reason: 'NOACARE_VALIDATION_DATABASE_URL is not set. This script never falls back to DATABASE_URL.',
    };
  }

  const target = parseSafeHostname(valUrl);
  if (!target || !target.host) {
    return { ok: false, reason: 'NOACARE_VALIDATION_DATABASE_URL is not a valid PostgreSQL URL.' };
  }

  if (target.database !== EXPECTED_DATABASE) {
    return {
      ok: false,
      reason: `Expected database "${EXPECTED_DATABASE}", received "${target.database || '(empty)'}".`,
    };
  }

  if (!target.host.endsWith('.neon.tech')) {
    return {
      ok: false,
      reason: `Target host "${target.host}" does not match *.neon.tech.`,
    };
  }

  // Explicitly refuse to match DATABASE_URL or its host if set in environment
  const prodUrl = typeof env.DATABASE_URL === 'string' ? env.DATABASE_URL.trim() : '';
  if (prodUrl) {
    if (prodUrl === valUrl) {
      return { ok: false, reason: 'NOACARE_VALIDATION_DATABASE_URL matches DATABASE_URL. Refusing to run.' };
    }
    const prod = parseSafeHostname(prodUrl);
    if (prod && prod.host === target.host) {
      return { ok: false, reason: 'Target host matches DATABASE_URL host (production). Refusing to run.' };
    }
  }

  // Require explicit branch confirmation via NOACARE_VALIDATION_BRANCH and NOACARE_VALIDATION_EXPECTED_HOST
  const confirmedBranch = String(env.NOACARE_VALIDATION_BRANCH || '').trim();
  const expectedHost = String(env.NOACARE_VALIDATION_EXPECTED_HOST || '').trim().toLowerCase();

  if (confirmedBranch !== EXPECTED_BRANCH) {
    return {
      ok: false,
      reason: `Set NOACARE_VALIDATION_BRANCH="${EXPECTED_BRANCH}" to confirm you copied the isolated branch URL.`,
    };
  }

  if (!expectedHost || expectedHost !== target.host) {
    return {
      ok: false,
      reason: `Set NOACARE_VALIDATION_EXPECTED_HOST to the exact isolated endpoint host ("${target.host}") to confirm target identity before any write.`,
    };
  }

  return { ok: true, connectionString: valUrl, target };
}

async function run() {
  const seedUser = process.argv.includes('--seed-user');
  const check = validateIsolatedTarget(process.env);
  if (!check.ok) failClosed(check.reason);

  const migrationSql = fs.readFileSync(MIGRATION_002, 'utf8');
  const rollbackSql = fs.readFileSync(ROLLBACK_002, 'utf8');

  const client = new Client({
    connectionString: check.connectionString,
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 10000,
    query_timeout: 20000,
  });

  await client.connect();
  try {
    const idRes = await client.query(
      'SELECT current_database() AS database, current_user AS role, version() AS version'
    );
    const id = idRes.rows[0];
    console.log('Connected to isolated Neon endpoint:');
    console.log(`  host:     ${check.target.host}`);
    console.log(`  database: ${id.database}`);
    console.log(`  role:     ${id.role}`);
    console.log(`  branch:   ${EXPECTED_BRANCH} (confirmed)`);
    console.log(`  server:   ${String(id.version).split('\n')[0]}`);

    if (id.database !== EXPECTED_DATABASE) {
      failClosed(`Server reported database "${id.database}", expected "${EXPECTED_DATABASE}".`);
    }

    // Confirm baseline schema exists
    const tableCheck = await client.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = 'healthcare_professionals'`
    );
    if (tableCheck.rowCount !== 1) {
      failClosed('Baseline table public.healthcare_professionals not found on isolated branch.');
    }

    const beforeCountRes = await client.query('SELECT COUNT(*)::int AS cnt FROM public.healthcare_professionals');
    const beforeCount = beforeCountRes.rows[0].cnt;
    console.log(`Pre-migration healthcare_professionals row count: ${beforeCount}`);

    // 1. Apply migration 002
    console.log('Step 1: Applying 002_settings_preferences_and_feedback.sql...');
    await client.query(migrationSql);

    // 2. Verify schema objects
    const colsAfter = await client.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'healthcare_professionals'
         AND column_name IN ('clinical_preferences', 'theme_preference')
       ORDER BY column_name`
    );
    if (colsAfter.rowCount !== 2) {
      failClosed(`Expected 2 new columns after migration 002, found ${colsAfter.rowCount}.`);
    }
    const tablesAfter = await client.query(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public'
         AND tablename IN ('password_reset_tokens', 'support_feedback_submissions')
       ORDER BY tablename`
    );
    if (tablesAfter.rowCount !== 2) {
      failClosed(`Expected 2 new tables after migration 002, found ${tablesAfter.rowCount}.`);
    }
    console.log('PASS: migration 002 created both columns and both tables.');

    // 3. Repeat execution idempotency test
    console.log('Step 2: Testing safe repeat execution of migration 002...');
    await client.query(migrationSql);
    console.log('PASS: repeat execution succeeded cleanly (idempotent).');

    // 4. Transactional functional tests (rolled back cleanly after assertions)
    console.log('Step 3: Verifying constraints, preferences JSONB, reset tokens & feedback audit inside transaction...');
    await client.query('BEGIN');
    try {
      const synthUser = `synth_mig_${crypto.randomBytes(4).toString('hex')}`;
      const synthPassHash = await bcrypt.hash(crypto.randomBytes(12).toString('hex'), 10);
      const insertedPro = await client.query(
        `INSERT INTO public.healthcare_professionals (
           full_name, professional_email, username, password_hash,
           professional_role, registration_number, hospital_or_organization, country,
           terms_accepted, privacy_accepted, professional_declaration, account_status
         )
         VALUES ($1, $2, $3, $4, 'doctor', 'SYNTH-REG-002', 'Synthetic Validation Hospital', 'India', true, true, true, 'active')
         RETURNING id, clinical_preferences, theme_preference`,
        ['Synthetic Migration Tester', `${synthUser}@example.invalid`, synthUser, synthPassHash]
      );
      const proId = insertedPro.rows[0].id;
      if (insertedPro.rows[0].theme_preference !== 'system') {
        throw new Error('Default theme_preference should be system.');
      }
      if (insertedPro.rows[0].clinical_preferences?.weightUnit !== 'kg') {
        throw new Error('Default clinical_preferences.weightUnit should be kg.');
      }

      // Invalid theme must violate CHECK constraint
      await client.query('SAVEPOINT sp_theme');
      let themeRejected = false;
      try {
        await client.query(
          `UPDATE public.healthcare_professionals SET theme_preference = 'neon_pink' WHERE id = $1`,
          [proId]
        );
      } catch (e) {
        if (e.code === '23514') themeRejected = true;
        else throw e;
      }
      await client.query('ROLLBACK TO SAVEPOINT sp_theme');
      if (!themeRejected) throw new Error('Invalid theme_preference was not rejected by CHECK constraint.');

      // Update valid preferences + theme
      const updated = await client.query(
        `UPDATE public.healthcare_professionals
         SET clinical_preferences = '{"weightUnit":"lb","heightUnit":"ft_in","creatinineUnit":"µmol/L"}'::jsonb,
             theme_preference = 'dark'
         WHERE id = $1
         RETURNING clinical_preferences, theme_preference`,
        [proId]
      );
      if (updated.rows[0].theme_preference !== 'dark' || updated.rows[0].clinical_preferences.weightUnit !== 'lb') {
        throw new Error('Preferences update failed to persist.');
      }

      // Reset token insert
      const tokHash = crypto.createHash('sha256').update(crypto.randomBytes(32)).digest('hex');
      await client.query(
        `INSERT INTO public.password_reset_tokens (token_hash, professional_id, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
        [tokHash, proId]
      );

      // Feedback audit insert + duplicate key rejection
      const idemKey = crypto.randomUUID();
      await client.query(
        `INSERT INTO public.support_feedback_submissions (
           idempotency_key, user_id, category, subject, provider_name, delivery_status
         ) VALUES ($1, $2, 'Settings / Account', 'Synthetic test', 'mock', 'SENT')`,
        [idemKey, proId]
      );
      await client.query('SAVEPOINT sp_dup');
      let dupRejected = false;
      try {
        await client.query(
          `INSERT INTO public.support_feedback_submissions (
             idempotency_key, user_id, category, subject, provider_name, delivery_status
           ) VALUES ($1, $2, 'Settings / Account', 'Duplicate test', 'mock', 'SENT')`,
          [idemKey, proId]
        );
      } catch (e) {
        if (e.code === '23505') dupRejected = true;
        else throw e;
      }
      await client.query('ROLLBACK TO SAVEPOINT sp_dup');
      if (!dupRejected) throw new Error('Duplicate idempotency_key was not rejected.');

      await client.query('ROLLBACK');
      console.log('PASS: defaults, CHECK constraint, JSONB prefs, reset token, and duplicate feedback guard verified (rolled back cleanly).');
    } catch (txErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    }

    // 5. Rollback script verification
    console.log('Step 4: Testing 002_settings_preferences_and_feedback_rollback.sql...');
    await client.query(rollbackSql);
    const colsRolledBack = await client.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'healthcare_professionals'
         AND column_name IN ('clinical_preferences', 'theme_preference')`
    );
    if (colsRolledBack.rowCount !== 0) {
      failClosed('Rollback did not remove new columns cleanly.');
    }
    const afterRollbackCount = (await client.query('SELECT COUNT(*)::int AS cnt FROM public.healthcare_professionals')).rows[0].cnt;
    if (afterRollbackCount !== beforeCount) {
      failClosed(`Baseline row count changed after rollback: before=${beforeCount}, after=${afterRollbackCount}`);
    }
    console.log(`PASS: rollback cleanly reversed migration 002 and preserved all ${afterRollbackCount} baseline rows.`);

    // 6. Reapply migration 002 so isolated branch stays ready for authenticated UI testing
    console.log('Step 5: Reapplying 002_settings_preferences_and_feedback.sql...');
    await client.query(migrationSql);
    console.log('PASS: migration 002 reapplied cleanly. Isolated branch is ready.');

    if (seedUser) {
      const synthPass = process.env.NOACARE_SYNTH_TEST_PASSWORD || 'NoaCareSynth!2026';
      const hash = await bcrypt.hash(synthPass, 12);
      await client.query(
        `INSERT INTO public.healthcare_professionals (
           full_name, professional_email, username, password_hash,
           professional_role, registration_number, hospital_or_organization, country,
           terms_accepted, privacy_accepted, professional_declaration, account_status
         )
         VALUES ($1, $2, $3, $4, 'doctor', 'SYNTH-UI-001', 'NOACare Validation Hospital', 'India', true, true, true, 'active')
         ON CONFLICT (username) DO UPDATE
           SET password_hash = EXCLUDED.password_hash,
               account_status = 'active'`,
        ['Dr. Synthetic Validator', 'synth.validator@example.invalid', 'synth_ui_validator', hash]
      );
      console.log('Seeded synthetic active account: username="synth_ui_validator" (password from NOACARE_SYNTH_TEST_PASSWORD or default test value).');
    }

    console.log('\nISOLATED NEON MIGRATION 002 VALIDATION: ALL CHECKS PASSED.');
  } finally {
    await client.end().catch(() => {});
  }
}

if (require.main === module) {
  run().catch((err) => {
    console.error(`[VALIDATION ERROR] ${err.code || err.name}: ${err.message}`);
    process.exit(1);
  });
}

module.exports = { validateIsolatedTarget, EXPECTED_BRANCH, EXPECTED_DATABASE };
