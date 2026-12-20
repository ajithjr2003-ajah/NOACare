'use strict';

const crypto = require('node:crypto');
const {
  escapeHtml,
  getEmailProviderConfig: getUnifiedEmailConfig,
  sendTransactionalEmail,
} = require('./emailProvider');

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const RESET_AUTH_TTL_MS = 10 * 60 * 1000; // 10 minutes
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const MAX_OTP_ATTEMPTS = 5;
const PURPOSE_PASSWORD_RECOVERY = 'password_recovery';
const OTP_RE = /^\d{6}$/;
const RESET_AUTH_RE = /^[0-9a-f]{64}$/i;

function getRecoveryEmailProviderConfig(env = process.env) {
  return getUnifiedEmailConfig(env);
}

function generateSixDigitOtp() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

function generateResetAuthorization() {
  return crypto.randomBytes(32).toString('hex');
}

function hashResetAuthorization(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

function hashOtp(otp, challengeId, professionalId, secret) {
  if (!secret || typeof secret !== 'string') {
    throw new Error('OTP hashing secret is missing.');
  }
  return crypto
    .createHmac('sha256', secret)
    .update(`${PURPOSE_PASSWORD_RECOVERY}:${challengeId}:${professionalId}:${otp}`)
    .digest('hex');
}

function constantTimeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (!/^[0-9a-f]{64}$/i.test(a) || !/^[0-9a-f]{64}$/i.test(b)) return false;
  const bufA = Buffer.from(a.toLowerCase(), 'hex');
  const bufB = Buffer.from(b.toLowerCase(), 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function buildOtpEmailTemplate({ fullName, otp, expiresMinutes = 5 }) {
  const safeName = fullName ? ` ${String(fullName).trim().slice(0, 80)}` : '';
  const safeHtmlName = escapeHtml(safeName);
  const subject = 'NOACare Password Recovery Verification Code';
  const text = [
    `Hello${safeName},`,
    '',
    'We received a request to reset the password for your NOACare account.',
    '',
    `Your 6-digit verification code is: ${otp}`,
    '',
    `This code expires in ${expiresMinutes} minutes and can only be used once.`,
    'For your security, do not share this code with anyone.',
    '',
    'If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.',
    '',
    '— NOACare Security',
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f4f7f9;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f293a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #d5e2ea;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;background:#0e5e78;color:#ffffff;">
          <strong style="font-size:18px;letter-spacing:0.01em;">NOACare</strong>
          <div style="font-size:12px;opacity:0.9;margin-top:2px;">Account Security Verification</div>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 12px;font-size:15px;">Hello${safeHtmlName},</p>
          <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#334e5e;">
            Use the following 6-digit verification code to reset your NOACare password:
          </p>
          <div style="margin:0 0 18px;padding:16px;border:1px solid #b8d3df;border-radius:10px;background:#f0f8fb;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;color:#0b3b50;">
            ${escapeHtml(otp)}
          </div>
          <p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#334e5e;">
            This code expires in <strong>${expiresMinutes} minutes</strong> and can only be used once. Do not share this code with anyone.
          </p>
          <p style="margin:0;font-size:12px;line-height:1.5;color:#5c7484;">
            If you did not request a password reset, you can safely ignore this email. Your password has not been changed.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

async function sendPasswordRecoveryOtpEmail({
  to,
  fullName = '',
  otp,
  idempotencyKey,
  env = process.env,
  fetcher = globalThis.fetch,
}) {
  const { subject, text, html } = buildOtpEmailTemplate({ fullName, otp, expiresMinutes: 5 });
  return sendTransactionalEmail({
    to,
    subject,
    text,
    html,
    idempotencyKey: `noacare-otp/${idempotencyKey}`,
    metadata: { purpose: PURPOSE_PASSWORD_RECOVERY },
    env,
    fetcher,
  });
}

module.exports = {
  OTP_TTL_MS,
  RESET_AUTH_TTL_MS,
  RESEND_COOLDOWN_MS,
  MAX_OTP_ATTEMPTS,
  PURPOSE_PASSWORD_RECOVERY,
  OTP_RE,
  RESET_AUTH_RE,
  getRecoveryEmailProviderConfig,
  generateSixDigitOtp,
  generateResetAuthorization,
  hashResetAuthorization,
  hashOtp,
  constantTimeHexEqual,
  buildOtpEmailTemplate,
  sendPasswordRecoveryOtpEmail,
};
