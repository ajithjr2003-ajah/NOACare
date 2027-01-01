'use strict';

const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require('@simplewebauthn/server');
const {
  CHALLENGE_TTL_MS,
  getAdminMfaEnforcementMode,
  validateOriginAndRpId,
  generateRecoveryCodes,
  canRevokeCredential,
  buildAdminMfaAuditEvent,
} = require('./adminMfaPolicy');

const RP_NAME = 'NOACare Administrator Security';

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function normalizeRecoveryCode(input) {
  if (typeof input !== 'string') return '';
  return input.replace(/[-\s]/g, '').trim().toUpperCase();
}

async function recordAudit(clientOrPool, event) {
  await clientOrPool.query(
    `INSERT INTO public.admin_mfa_audit_events
       (event_id, actor_user_id, target_user_id, event_type, outcome, reason_code)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      event.eventId,
      event.actorUserId,
      event.targetUserId,
      event.eventType,
      event.outcome,
      event.reasonCode,
    ]
  );
}

async function verifyOwnerPassword(pool, userId, currentPassword) {
  if (typeof currentPassword !== 'string' || !currentPassword || Buffer.byteLength(currentPassword, 'utf8') > 72) {
    return false;
  }
  const r = await pool.query(
    `SELECT id, password_hash, account_status FROM public.healthcare_professionals WHERE id = $1`,
    [userId]
  );
  if (r.rowCount !== 1 || r.rows[0].account_status !== 'active') return false;
  return bcrypt.compare(currentPassword, r.rows[0].password_hash);
}

async function getMfaStatus({ pool, userId, env = process.env }) {
  const mode = getAdminMfaEnforcementMode(env);
  const creds = await pool.query(
    `SELECT id, label, transports, backed_up, created_at, last_used_at
     FROM public.admin_mfa_credentials
     WHERE user_id = $1 AND revoked_at IS NULL
     ORDER BY created_at ASC, id ASC`,
    [userId]
  );
  const recovery = await pool.query(
    `SELECT count(*)::integer AS unused_count
     FROM public.admin_mfa_recovery_codes
     WHERE user_id = $1 AND used_at IS NULL AND revoked_at IS NULL`,
    [userId]
  );
  return {
    enforcementMode: mode,
    activeCredentials: creds.rows,
    activeCredentialCount: creds.rowCount,
    unusedRecoveryCodes: recovery.rows[0]?.unused_count ?? 0,
    emailOtpBypassAllowed: false,
  };
}

async function startRegistration({
  pool,
  userId,
  username,
  fullName,
  rpId,
  expectedOrigin,
  currentPassword,
  env = process.env,
}) {
  const binding = validateOriginAndRpId({ origin: expectedOrigin, rpId, env });
  if (!binding.valid) {
    return { ok: false, status: 400, code: binding.code, message: 'Invalid WebAuthn origin or RP ID.' };
  }
  const pwOk = await verifyOwnerPassword(pool, userId, currentPassword);
  if (!pwOk) {
    await recordAudit(pool, buildAdminMfaAuditEvent({
      actorUserId: userId,
      targetUserId: userId,
      eventType: 'mfa_enroll_failed',
      outcome: 'denied',
      reasonCode: 'REAUTH_FAILED',
    }));
    return { ok: false, status: 403, code: 'REAUTH_FAILED', message: 'Password reauthentication failed.' };
  }

  const existing = await pool.query(
    `SELECT credential_id, transports FROM public.admin_mfa_credentials WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: binding.rpId,
    userName: String(username || userId),
    userDisplayName: String(fullName || username || 'NOACare Administrator'),
    userID: Buffer.from(`noacare-admin:${String(userId)}`, 'utf8'),
    attestationType: 'none',
    excludeCredentials: existing.rows.map((row) => ({
      id: row.credential_id,
      transports: Array.isArray(row.transports) ? row.transports : undefined,
    })),
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'required',
    },
    timeout: CHALLENGE_TTL_MS,
  });

  const challengeHash = sha256Hex(options.challenge);
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS).toISOString();
  await pool.query(
    `INSERT INTO public.admin_mfa_challenges
       (user_id, purpose, challenge_sha256, rp_id, expected_origin, expires_at)
     VALUES ($1, 'enroll', $2, $3, $4, $5)`,
    [userId, challengeHash, binding.rpId, binding.origin, expiresAt]
  );
  await recordAudit(pool, buildAdminMfaAuditEvent({
    actorUserId: userId,
    targetUserId: userId,
    eventType: 'mfa_enroll_started',
    outcome: 'info',
    reasonCode: 'CHALLENGE_ISSUED',
  }));
  return { ok: true, status: 200, options };
}

async function consumeChallengeFromClientData(client, { userId, purpose, clientDataJSON }) {
  if (typeof clientDataJSON !== 'string' || !clientDataJSON) {
    return { ok: false, code: 'CLIENT_DATA_MISSING' };
  }
  let challenge;
  try {
    const parsed = JSON.parse(Buffer.from(clientDataJSON, 'base64url').toString('utf8'));
    challenge = parsed?.challenge;
  } catch {
    return { ok: false, code: 'CLIENT_DATA_MALFORMED' };
  }
  if (typeof challenge !== 'string' || !challenge) {
    return { ok: false, code: 'CHALLENGE_MISSING' };
  }
  const challengeHash = sha256Hex(challenge);
  const r = await client.query(
    `UPDATE public.admin_mfa_challenges
     SET consumed_at = NOW()
     WHERE challenge_sha256 = $1
       AND user_id = $2
       AND purpose = $3
       AND consumed_at IS NULL
       AND expires_at > NOW()
     RETURNING id, rp_id, expected_origin`,
    [challengeHash, userId, purpose]
  );
  if (r.rowCount !== 1) {
    return { ok: false, code: 'CHALLENGE_INVALID_OR_REPLAYED' };
  }
  return {
    ok: true,
    challenge,
    rpId: r.rows[0].rp_id,
    expectedOrigin: r.rows[0].expected_origin,
  };
}

async function finishRegistration({ pool, userId, response, label, rpId, expectedOrigin }) {
  const cleanLabel = typeof label === 'string' ? label.trim().slice(0, 80) : '';
  if (!cleanLabel) {
    return { ok: false, status: 400, code: 'INVALID_LABEL', message: 'Provide a label for this authenticator.' };
  }
  let client;
  let tx = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    tx = true;
    const consumed = await consumeChallengeFromClientData(client, {
      userId,
      purpose: 'enroll',
      clientDataJSON: response?.response?.clientDataJSON,
    });
    if (!consumed.ok) {
      await recordAudit(client, buildAdminMfaAuditEvent({
        actorUserId: userId,
        targetUserId: userId,
        eventType: 'mfa_enroll_failed',
        outcome: 'denied',
        reasonCode: consumed.code,
      }));
      await client.query('COMMIT');
      tx = false;
      return { ok: false, status: 400, code: consumed.code, message: 'Registration challenge expired, invalid, or already used.' };
    }
    // Commit single-use challenge consumption immediately so thrown verification
    // errors can never roll back consumption and allow replay.
    await client.query('COMMIT');
    tx = false;

    if (consumed.rpId !== String(rpId || '').trim().toLowerCase() || consumed.expectedOrigin !== expectedOrigin) {
      await recordAudit(client, buildAdminMfaAuditEvent({
        actorUserId: userId,
        targetUserId: userId,
        eventType: 'mfa_enroll_failed',
        outcome: 'denied',
        reasonCode: 'ORIGIN_RPID_MISMATCH',
      }));
      return { ok: false, status: 403, code: 'ORIGIN_RPID_MISMATCH', message: 'Origin or relying-party ID mismatch.' };
    }

    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: consumed.challenge,
        expectedOrigin: consumed.expectedOrigin,
        expectedRPID: consumed.rpId,
        requireUserVerification: true,
      });
    } catch {
      await recordAudit(client, buildAdminMfaAuditEvent({
        actorUserId: userId,
        targetUserId: userId,
        eventType: 'mfa_enroll_failed',
        outcome: 'failed',
        reasonCode: 'REGISTRATION_NOT_VERIFIED',
      }));
      return { ok: false, status: 400, code: 'REGISTRATION_NOT_VERIFIED', message: 'Passkey registration could not be verified.' };
    }

    if (!verification.verified || !verification.registrationInfo) {
      await recordAudit(client, buildAdminMfaAuditEvent({
        actorUserId: userId,
        targetUserId: userId,
        eventType: 'mfa_enroll_failed',
        outcome: 'failed',
        reasonCode: 'REGISTRATION_NOT_VERIFIED',
      }));
      return { ok: false, status: 400, code: 'REGISTRATION_NOT_VERIFIED', message: 'Passkey registration could not be verified.' };
    }

    await client.query('BEGIN');
    tx = true;

    const { credential, credentialBackedUp, aaguid } = verification.registrationInfo;
    const transports = Array.isArray(response?.response?.transports) ? response.response.transports : [];
    const inserted = await client.query(
      `INSERT INTO public.admin_mfa_credentials
         (user_id, credential_id, public_key_cose, sign_count, transports, label, aaguid, backed_up, user_verified_on_register)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)
       RETURNING id, label, transports, backed_up, created_at`,
      [
        userId,
        credential.id,
        Buffer.from(credential.publicKey),
        credential.counter ?? 0,
        transports,
        cleanLabel,
        aaguid || null,
        Boolean(credentialBackedUp),
      ]
    );
    await recordAudit(client, buildAdminMfaAuditEvent({
      actorUserId: userId,
      targetUserId: userId,
      eventType: 'mfa_enroll_succeeded',
      outcome: 'success',
      reasonCode: 'PASSKEY_REGISTERED',
    }));
    await client.query('COMMIT');
    tx = false;
    return { ok: true, status: 201, credential: inserted.rows[0] };
  } catch (error) {
    if (client && tx) {
      try { await client.query('ROLLBACK'); } catch { /* ignore rollback error */ }
    }
    return { ok: false, status: 400, code: 'REGISTRATION_ERROR', message: 'Passkey registration failed.' };
  } finally {
    client?.release();
  }
}

async function startAuthentication({ pool, userId, purpose = 'login', rpId, expectedOrigin, env = process.env }) {
  if (!['login', 'step_up'].includes(purpose)) {
    return { ok: false, status: 400, code: 'INVALID_PURPOSE', message: 'Invalid MFA verification purpose.' };
  }
  const binding = validateOriginAndRpId({ origin: expectedOrigin, rpId, env });
  if (!binding.valid) {
    return { ok: false, status: 400, code: binding.code, message: 'Invalid WebAuthn origin or RP ID.' };
  }
  const creds = await pool.query(
    `SELECT credential_id, transports FROM public.admin_mfa_credentials WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );
  if (creds.rowCount === 0) {
    return { ok: false, status: 409, code: 'NO_MFA_CREDENTIALS', message: 'No active administrator passkeys are registered.' };
  }

  const options = await generateAuthenticationOptions({
    rpID: binding.rpId,
    userVerification: 'required',
    allowCredentials: creds.rows.map((row) => ({
      id: row.credential_id,
      transports: Array.isArray(row.transports) ? row.transports : undefined,
    })),
    timeout: CHALLENGE_TTL_MS,
  });

  await pool.query(
    `INSERT INTO public.admin_mfa_challenges
       (user_id, purpose, challenge_sha256, rp_id, expected_origin, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [userId, purpose, sha256Hex(options.challenge), binding.rpId, binding.origin, new Date(Date.now() + CHALLENGE_TTL_MS).toISOString()]
  );
  return { ok: true, status: 200, options };
}

async function finishAuthentication({ pool, userId, purpose = 'login', response, rpId, expectedOrigin }) {
  if (!['login', 'step_up'].includes(purpose)) {
    return { ok: false, status: 400, code: 'INVALID_PURPOSE', message: 'Invalid MFA verification purpose.' };
  }
  const successEvent = purpose === 'step_up' ? 'mfa_step_up_succeeded' : 'mfa_verify_succeeded';
  const failEvent = purpose === 'step_up' ? 'mfa_step_up_failed' : 'mfa_verify_failed';
  let client;
  let tx = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    tx = true;
    const consumed = await consumeChallengeFromClientData(client, {
      userId,
      purpose,
      clientDataJSON: response?.response?.clientDataJSON,
    });
    if (!consumed.ok) {
      await recordAudit(client, buildAdminMfaAuditEvent({
        actorUserId: userId,
        targetUserId: userId,
        eventType: failEvent,
        outcome: 'denied',
        reasonCode: consumed.code,
      }));
      await client.query('COMMIT');
      tx = false;
      return { ok: false, status: 400, code: consumed.code, message: 'Authentication challenge expired, invalid, or already used.' };
    }
    // Commit single-use challenge consumption immediately so thrown verification
    // errors can never roll back consumption and allow replay.
    await client.query('COMMIT');
    tx = false;
    if (consumed.rpId !== String(rpId || '').trim().toLowerCase() || consumed.expectedOrigin !== expectedOrigin) {
      await recordAudit(client, buildAdminMfaAuditEvent({
        actorUserId: userId,
        targetUserId: userId,
        eventType: failEvent,
        outcome: 'denied',
        reasonCode: 'ORIGIN_RPID_MISMATCH',
      }));
      return { ok: false, status: 403, code: 'ORIGIN_RPID_MISMATCH', message: 'Origin or relying-party ID mismatch.' };
    }

    await client.query('BEGIN');
    tx = true;
    const credRow = await client.query(
      `SELECT id, credential_id, public_key_cose, sign_count, transports
       FROM public.admin_mfa_credentials
       WHERE user_id = $1 AND credential_id = $2 AND revoked_at IS NULL
       FOR UPDATE`,
      [userId, String(response?.id || '')]
    );
    if (credRow.rowCount !== 1) {
      await recordAudit(client, buildAdminMfaAuditEvent({
        actorUserId: userId,
        targetUserId: userId,
        eventType: failEvent,
        outcome: 'denied',
        reasonCode: 'CREDENTIAL_NOT_FOUND',
      }));
      await client.query('COMMIT');
      tx = false;
      return { ok: false, status: 403, code: 'CREDENTIAL_NOT_FOUND', message: 'Passkey not recognized for this administrator.' };
    }

    const cred = credRow.rows[0];
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: consumed.challenge,
      expectedOrigin: consumed.expectedOrigin,
      expectedRPID: consumed.rpId,
      requireUserVerification: true,
      credential: {
        id: cred.credential_id,
        publicKey: new Uint8Array(cred.public_key_cose),
        counter: Number(cred.sign_count || 0),
        transports: Array.isArray(cred.transports) ? cred.transports : undefined,
      },
    });
    if (!verification.verified) {
      await recordAudit(client, buildAdminMfaAuditEvent({
        actorUserId: userId,
        targetUserId: userId,
        eventType: failEvent,
        outcome: 'failed',
        reasonCode: 'ASSERTION_NOT_VERIFIED',
      }));
      await client.query('COMMIT');
      tx = false;
      return { ok: false, status: 403, code: 'ASSERTION_NOT_VERIFIED', message: 'Passkey verification failed.' };
    }

    const newCounter = verification.authenticationInfo.newCounter;
    await client.query(
      `UPDATE public.admin_mfa_credentials
       SET sign_count = $1, last_used_at = NOW()
       WHERE id = $2`,
      [newCounter, cred.id]
    );
    await recordAudit(client, buildAdminMfaAuditEvent({
      actorUserId: userId,
      targetUserId: userId,
      eventType: successEvent,
      outcome: 'success',
      reasonCode: 'PASSKEY_VERIFIED',
    }));
    await client.query('COMMIT');
    tx = false;
    return { ok: true, status: 200, verifiedAtMs: Date.now() };
  } catch {
    if (client && tx) {
      try { await client.query('ROLLBACK'); } catch { /* ignore */ }
    }
    return { ok: false, status: 403, code: 'AUTHENTICATION_ERROR', message: 'Passkey verification failed.' };
  } finally {
    client?.release();
  }
}

async function regenerateRecoveryCodes({ pool, userId, currentPassword }) {
  const pwOk = await verifyOwnerPassword(pool, userId, currentPassword);
  if (!pwOk) {
    return { ok: false, status: 403, code: 'REAUTH_FAILED', message: 'Password reauthentication failed.' };
  }
  const active = await pool.query(
    `SELECT count(*)::integer AS c FROM public.admin_mfa_credentials WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );
  if ((active.rows[0]?.c ?? 0) < 1) {
    return { ok: false, status: 409, code: 'NO_MFA_CREDENTIALS', message: 'Enroll at least one passkey before generating recovery codes.' };
  }
  const { plaintext, hashed } = generateRecoveryCodes(10);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize recovery-code rotation per administrator account to prevent races.
    await client.query('SELECT id FROM public.healthcare_professionals WHERE id = $1 FOR UPDATE', [userId]);
    await client.query(
      `UPDATE public.admin_mfa_recovery_codes SET revoked_at = NOW() WHERE user_id = $1 AND used_at IS NULL AND revoked_at IS NULL`,
      [userId]
    );
    for (const h of hashed) {
      await client.query(
        `INSERT INTO public.admin_mfa_recovery_codes (user_id, code_sha256) VALUES ($1, $2)`,
        [userId, h.codeSha256]
      );
    }
    await recordAudit(client, buildAdminMfaAuditEvent({
      actorUserId: userId,
      targetUserId: userId,
      eventType: 'mfa_recovery_codes_regenerated',
      outcome: 'success',
      reasonCode: 'CODES_ROTATED',
    }));
    await client.query('COMMIT');
    return { ok: true, status: 200, recoveryCodes: plaintext };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function verifyAndConsumeRecoveryCode({ pool, userId, inputCode }) {
  const normalized = normalizeRecoveryCode(inputCode);
  if (!/^[0-9A-F]{32}$/.test(normalized)) {
    return { ok: false, status: 400, code: 'RECOVERY_CODE_INVALID', message: 'Invalid recovery code.' };
  }
  const digest = sha256Hex(normalized);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE public.admin_mfa_recovery_codes
       SET used_at = NOW()
       WHERE user_id = $1 AND code_sha256 = $2 AND used_at IS NULL AND revoked_at IS NULL
       RETURNING id`,
      [userId, digest]
    );
    if (updated.rowCount !== 1) {
      await recordAudit(client, buildAdminMfaAuditEvent({
        actorUserId: userId,
        targetUserId: userId,
        eventType: 'mfa_recovery_code_failed',
        outcome: 'denied',
        reasonCode: 'CODE_INVALID_OR_USED',
      }));
      await client.query('COMMIT');
      return { ok: false, status: 403, code: 'RECOVERY_CODE_INVALID', message: 'Invalid or already-used recovery code.' };
    }
    await recordAudit(client, buildAdminMfaAuditEvent({
      actorUserId: userId,
      targetUserId: userId,
      eventType: 'mfa_recovery_code_used',
      outcome: 'success',
      reasonCode: 'RECOVERY_CODE_ACCEPTED',
    }));
    await client.query('COMMIT');
    return { ok: true, status: 200, verifiedAtMs: Date.now() };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function revokeCredential({ pool, actorUserId, credentialDbId, reason, env = process.env }) {
  if (typeof reason !== 'string' || reason.trim().length < 10 || reason.length > 500) {
    return { ok: false, status: 400, code: 'INVALID_REASON', message: 'Revocation reason must be 10–500 characters.' };
  }
  const mode = getAdminMfaEnforcementMode(env);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize credential revocation per administrator account so concurrent
    // revocations cannot both pass the anti-lockout count check.
    await client.query('SELECT id FROM public.healthcare_professionals WHERE id = $1 FOR UPDATE', [actorUserId]);
    const active = await client.query(
      `SELECT count(*)::integer AS c FROM public.admin_mfa_credentials WHERE user_id = $1 AND revoked_at IS NULL`,
      [actorUserId]
    );
    const recovery = await client.query(
      `SELECT count(*)::integer AS c FROM public.admin_mfa_recovery_codes WHERE user_id = $1 AND used_at IS NULL AND revoked_at IS NULL`,
      [actorUserId]
    );
    const guard = canRevokeCredential({
      activeCredentialCount: active.rows[0]?.c ?? 0,
      hasUnusedRecoveryCodes: (recovery.rows[0]?.c ?? 0) > 0,
      enforcementMode: mode,
    });
    if (!guard.allowed) {
      await recordAudit(client, buildAdminMfaAuditEvent({
        actorUserId,
        targetUserId: actorUserId,
        eventType: 'mfa_lockout_guard_triggered',
        outcome: 'denied',
        reasonCode: guard.code,
      }));
      await client.query('COMMIT');
      return { ok: false, status: 409, code: guard.code, message: guard.message };
    }
    const revoked = await client.query(
      `UPDATE public.admin_mfa_credentials
       SET revoked_at = NOW(), revoked_by = $1, revoke_reason = $2
       WHERE id = $3 AND user_id = $1 AND revoked_at IS NULL
       RETURNING id, label, revoked_at`,
      [actorUserId, reason.trim(), credentialDbId]
    );
    if (revoked.rowCount !== 1) {
      await client.query('ROLLBACK');
      return { ok: false, status: 404, code: 'CREDENTIAL_NOT_FOUND', message: 'Authenticator not found or already revoked.' };
    }
    await recordAudit(client, buildAdminMfaAuditEvent({
      actorUserId,
      targetUserId: actorUserId,
      eventType: 'mfa_credential_revoked',
      outcome: 'success',
      reasonCode: 'PASSKEY_REVOKED',
    }));
    await client.query('COMMIT');
    return { ok: true, status: 200, credential: revoked.rows[0] };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  getMfaStatus,
  startRegistration,
  finishRegistration,
  startAuthentication,
  finishAuthentication,
  regenerateRecoveryCodes,
  verifyAndConsumeRecoveryCode,
  revokeCredential,
};
