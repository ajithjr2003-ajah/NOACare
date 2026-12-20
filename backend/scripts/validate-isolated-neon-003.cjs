'use strict';

// Fail-closed validator for migrations 002 & 003 against the isolated Neon branch.
// Reads EXCLUSIVELY from NOACARE_VALIDATION_DATABASE_URL.
// Requires exact endpoint hostname match (NOACARE_VALIDATION_EXPECTED_HOST) and
// independently blocks any match with backend/.env or env DATABASE_URL host.
// Never prints credentials, API keys, or full connection strings.

const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const EXPECTED_BRANCH = 'noacare-ui-settings-validation';
const EXPECTED_DATABASE = 'neondb';

function failClosed(message) {
  console.error(`[FAIL-CLOSED] ${message}`);
  process.exit(1);
}

function parseSafeTarget(rawUrl) {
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

function readProductionHostFromEnvFile() {
  try {
    const envPath = path.resolve(__dirname, '../.env');
    if (!fs.existsSync(envPath)) return null;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      if (trimmed.startsWith('DATABASE_URL=')) {
        const raw = trimmed.slice('DATABASE_URL='.length).trim().replace(/^['"]|['"]$/g, '');
        const parsed = parseSafeTarget(raw);
        if (parsed?.host) return parsed.host;
      }
    }
  } catch {
    // Ignore read errors; other guards still apply
  }
  return null;
}

function validateIsolatedTarget(env = process.env) {
  const valUrl = typeof env.NOACARE_VALIDATION_DATABASE_URL === 'string'
    ? env.NOACARE_VALIDATION_DATABASE_URL.trim()
    : '';
  if (!valUrl) {
    return { ok: false, reason: 'NOACARE_VALIDATION_DATABASE_URL is not set. Never falls back to DATABASE_URL.' };
  }

  const target = parseSafeTarget(valUrl);
  if (!target || !target.host) {
    return { ok: false, reason: 'NOACARE_VALIDATION_DATABASE_URL is not a valid PostgreSQL URL.' };
  }
  if (target.database !== EXPECTED_DATABASE) {
    return { ok: false, reason: `Expected database "${EXPECTED_DATABASE}", received "${target.database || '(empty)'}".` };
  }
  if (!target.host.endsWith('.neon.tech')) {
    return { ok: false, reason: `Target host "${target.host}" does not end with .neon.tech.` };
  }

  // Block matching process.env.DATABASE_URL host
  const envProdUrl = typeof env.DATABASE_URL === 'string' ? env.DATABASE_URL.trim() : '';
  if (envProdUrl) {
    const envProd = parseSafeTarget(envProdUrl);
    if (envProdUrl === valUrl || (envProd && envProd.host === target.host)) {
      return { ok: false, reason: 'Validation URL matches DATABASE_URL endpoint host. Refusing to run.' };
    }
  }

  // Independently block matching backend/.env DATABASE_URL host
  const fileProdHost = readProductionHostFromEnvFile();
  if (fileProdHost && fileProdHost === target.host) {
    return { ok: false, reason: 'Validation URL matches backend/.env DATABASE_URL endpoint host. Refusing to run.' };
  }

  // Require explicit branch confirmation AND exact independently verified endpoint hostname
  const confirmedBranch = String(env.NOACARE_VALIDATION_BRANCH || '').trim();
  if (confirmedBranch !== EXPECTED_BRANCH) {
    return {
      ok: false,
      reason: `NOACARE_VALIDATION_BRANCH must equal "${EXPECTED_BRANCH}".`,
    };
  }

  const expectedHost = String(env.NOACARE_VALIDATION_EXPECTED_HOST || '').trim().toLowerCase();
  if (!expectedHost || !expectedHost.endsWith('.neon.tech')) {
    return {
      ok: false,
      reason: 'NOACARE_VALIDATION_EXPECTED_HOST must be set to the exact *.neon.tech endpoint host confirmed from the Neon Console.',
    };
  }
  if (expectedHost !== target.host) {
    return {
      ok: false,
      reason: `Endpoint host mismatch: URL host does not match NOACARE_VALIDATION_EXPECTED_HOST. Refusing to connect.`,
    };
  }

  return { ok: true, connectionString: valUrl, target };
}

function normalizeSslVerifyFull(rawUrl) {
  const parsed = new URL(rawUrl);
  const currentMode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
  if (!currentMode || currentMode === 'require' || currentMode === 'prefer' || currentMode === 'verify-ca') {
    parsed.searchParams.set('sslmode', 'verify-full');
  }
  return parsed.toString();
}

async function main() {
  const check = validateIsolatedTarget(process.env);
  if (!check.ok) failClosed(check.reason);

  // sslmode=verify-full enforces full TLS certificate and hostname verification
  // cleanly without conflicting with a separate ssl object or sslmode=require warning.
  const client = new Client({
    connectionString: normalizeSslVerifyFull(check.connectionString),
    enableChannelBinding: true,
  });
  try {
    await client.connect();

    const meta = await client.query('SELECT current_database() AS db, inet_server_addr() AS addr');
    console.log(`Verified isolated endpoint host: ${check.target.host}`);
    console.log(`Connected database: ${meta.rows[0]?.db || 'unknown'}`);

    const mig002Path = path.resolve(__dirname, '../migrations/002_settings_preferences_and_feedback.sql');
    const mig003Path = path.resolve(__dirname, '../migrations/003_password_reset_otp.sql');

    const checkCols = await client.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'healthcare_professionals'
         AND column_name IN ('clinical_preferences', 'theme_preference')`
    );
    if (checkCols.rowCount < 2) {
      console.log('Applying additive migration 002...');
      await client.query(fs.readFileSync(mig002Path, 'utf8'));
    } else {
      console.log('Migration 002: already applied.');
    }

    const checkOtp = await client.query(
      `SELECT to_regclass('public.password_reset_otp_challenges') AS tbl`
    );
    if (!checkOtp.rows[0]?.tbl) {
      console.log('Applying additive migration 003...');
      await client.query(fs.readFileSync(mig003Path, 'utf8'));
    } else {
      console.log('Migration 003: already applied.');
    }

    const verify = await client.query(
      `SELECT
         to_regclass('public.password_reset_tokens') AS reset_tokens,
         to_regclass('public.support_feedback_submissions') AS feedback_audit,
         to_regclass('public.password_reset_otp_challenges') AS otp_challenges`
    );
    const row = verify.rows[0];
    if (!row.reset_tokens || !row.feedback_audit || !row.otp_challenges) {
      failClosed('One or more required migration tables are missing after validation.');
    }

    console.log('Verified tables:');
    console.log('  - password_reset_tokens: OK');
    console.log('  - support_feedback_submissions: OK');
    console.log('  - password_reset_otp_challenges: OK');
    console.log('Isolated DB validation complete.');
  } finally {
    await client.end().catch(() => {});
  }
}

if (require.main === module) {
  main().catch((err) => failClosed(err?.message || 'Unknown error'));
}

module.exports = { parseSafeTarget, validateIsolatedTarget };
