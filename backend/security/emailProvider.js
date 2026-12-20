'use strict';

const DEFAULT_FEEDBACK_RECIPIENT = 'noacareissue@gmail.com';
const DEFAULT_SENDER_EMAIL = 'noacareissue@gmail.com';
const DEFAULT_SENDER_NAME = 'NOACare Support';
const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getFeedbackRecipient(env = process.env) {
  const configured = typeof env.NOACARE_FEEDBACK_EMAIL === 'string'
    ? env.NOACARE_FEEDBACK_EMAIL.trim().toLowerCase()
    : '';
  if (configured && EMAIL_RE.test(configured)) {
    return configured;
  }
  return DEFAULT_FEEDBACK_RECIPIENT;
}

function getEmailProviderConfig(env = process.env) {
  const explicitProvider = typeof env.NOACARE_EMAIL_PROVIDER === 'string'
    ? env.NOACARE_EMAIL_PROVIDER.trim().toLowerCase()
    : '';

  // 1. Brevo HTTPS Transactional Email API
  const brevoKey = typeof env.BREVO_API_KEY === 'string' ? env.BREVO_API_KEY.trim() : '';
  const brevoSenderEmail = typeof env.BREVO_SENDER_EMAIL === 'string' && env.BREVO_SENDER_EMAIL.trim()
    ? env.BREVO_SENDER_EMAIL.trim()
    : DEFAULT_SENDER_EMAIL;
  const brevoSenderName = typeof env.BREVO_SENDER_NAME === 'string' && env.BREVO_SENDER_NAME.trim()
    ? env.BREVO_SENDER_NAME.trim()
    : DEFAULT_SENDER_NAME;

  if (
    (explicitProvider === 'brevo' || (!explicitProvider && brevoKey)) &&
    brevoKey.length >= 16 &&
    EMAIL_RE.test(brevoSenderEmail)
  ) {
    return {
      provider: 'brevo',
      apiKey: brevoKey,
      senderEmail: brevoSenderEmail,
      senderName: brevoSenderName,
      from: `${brevoSenderName} <${brevoSenderEmail}>`,
      endpoint: BREVO_ENDPOINT,
    };
  }

  // If explicitly forced to brevo without valid key, fail closed rather than silently falling back.
  if (explicitProvider === 'brevo') {
    return null;
  }

  // 2. Existing Resend HTTPS API integration (backward compatible)
  const resendKey = typeof env.NOACARE_FEEDBACK_API_KEY === 'string'
    ? env.NOACARE_FEEDBACK_API_KEY.trim()
    : (typeof env.NOACARE_EMAIL_API_KEY === 'string' ? env.NOACARE_EMAIL_API_KEY.trim() : '');
  const fromEmail = (typeof env.NOACARE_FEEDBACK_FROM === 'string' && env.NOACARE_FEEDBACK_FROM.trim()) ||
    (typeof env.NOACARE_EMAIL_FROM === 'string' && env.NOACARE_EMAIL_FROM.trim()) ||
    'NOACare Support <onboarding@resend.dev>';
  const fromAddressMatch = fromEmail.match(/([A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/);
  if (resendKey && /^re_[A-Za-z0-9_-]{10,200}$/.test(resendKey) && fromAddressMatch) {
    return {
      provider: 'resend',
      apiKey: resendKey,
      from: fromEmail,
      senderEmail: fromAddressMatch[1],
      senderName: brevoSenderName,
      endpoint: RESEND_ENDPOINT,
    };
  }

  // 3. Existing authenticated HTTPS relay (backward compatible)
  const relayUrl = typeof env.NOACARE_FEEDBACK_RELAY_URL === 'string' ? env.NOACARE_FEEDBACK_RELAY_URL.trim() : '';
  const relayToken = typeof env.NOACARE_FEEDBACK_RELAY_TOKEN === 'string' ? env.NOACARE_FEEDBACK_RELAY_TOKEN.trim() : '';
  if (relayUrl && /^https:\/\/.+/.test(relayUrl) && relayToken.length >= 16) {
    return {
      provider: 'relay',
      endpoint: relayUrl,
      token: relayToken,
      from: fromAddressMatch ? fromEmail : DEFAULT_SENDER_EMAIL,
      senderEmail: fromAddressMatch ? fromAddressMatch[1] : DEFAULT_SENDER_EMAIL,
      senderName: brevoSenderName,
    };
  }

  return null;
}

function wrapBrandedHtml({ heading, subheading = 'NOACare Notification', bodyHtml, footerNote }) {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f4f7f9;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f293a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #d5e2ea;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;background:#0e5e78;color:#ffffff;">
          <strong style="font-size:18px;letter-spacing:0.01em;">${escapeHtml(heading || 'NOACare')}</strong>
          <div style="font-size:12px;opacity:0.9;margin-top:2px;">${escapeHtml(subheading)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;font-size:14px;line-height:1.55;color:#1e3a4a;">
          ${bodyHtml}
          ${footerNote ? `<p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#5c7484;">${escapeHtml(footerNote)}</p>` : ''}
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function sendTransactionalEmail({
  to,
  replyTo = '',
  subject,
  text,
  html = '',
  idempotencyKey = '',
  metadata = undefined,
  env = process.env,
  fetcher = globalThis.fetch,
}) {
  const providerCfg = getEmailProviderConfig(env);
  if (!providerCfg) {
    return { ok: false, status: 'NOT_CONFIGURED' };
  }
  if (typeof fetcher !== 'function') {
    return { ok: false, status: 'NO_FETCH' };
  }
  const recipient = typeof to === 'string' ? to.trim() : '';
  if (!EMAIL_RE.test(recipient)) {
    return { ok: false, status: 'INVALID_RECIPIENT' };
  }
  const cleanReplyTo = typeof replyTo === 'string' && EMAIL_RE.test(replyTo.trim())
    ? replyTo.trim()
    : '';

  let requestInit;
  if (providerCfg.provider === 'brevo') {
    requestInit = {
      method: 'POST',
      redirect: 'error',
      headers: {
        'api-key': providerCfg.apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        sender: {
          name: providerCfg.senderName,
          email: providerCfg.senderEmail,
        },
        to: [{ email: recipient }],
        ...(cleanReplyTo ? { replyTo: { email: cleanReplyTo } } : {}),
        subject,
        textContent: text,
        ...(html ? { htmlContent: html } : {}),
      }),
    };
  } else if (providerCfg.provider === 'resend') {
    requestInit = {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: `Bearer ${providerCfg.apiKey}`,
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        from: providerCfg.from,
        to: [recipient],
        ...(cleanReplyTo ? { reply_to: cleanReplyTo } : {}),
        subject,
        text,
        ...(html ? { html } : {}),
      }),
    };
  } else {
    requestInit = {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: `Bearer ${providerCfg.token}`,
        'Content-Type': 'application/json',
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        to: recipient,
        replyTo: cleanReplyTo || undefined,
        subject,
        text,
        ...(html ? { html } : {}),
        ...(metadata ? { metadata } : {}),
      }),
    };
  }

  try {
    const response = await fetcher(providerCfg.endpoint, requestInit);
    if (!response || !response.ok) {
      return {
        ok: false,
        provider: providerCfg.provider,
        status: `PROVIDER_HTTP_${response?.status ?? 'UNKNOWN'}`,
      };
    }
    const receipt = await response.json().catch(() => null);
    const messageId =
      typeof receipt?.messageId === 'string' && receipt.messageId.trim()
        ? receipt.messageId.trim()
        : (typeof receipt?.id === 'string' && receipt.id.trim() ? receipt.id.trim() : '');
    if (!messageId) {
      return {
        ok: false,
        provider: providerCfg.provider,
        status: 'MISSING_RECEIPT',
      };
    }
    return {
      ok: true,
      provider: providerCfg.provider,
      messageId,
    };
  } catch {
    return {
      ok: false,
      provider: providerCfg.provider,
      status: 'PROVIDER_ERROR',
    };
  }
}

async function sendRegistrationVerificationEmail({ to, fullName = '', verificationUrl, env = process.env, fetcher = globalThis.fetch }) {
  const safeName = fullName ? ` ${String(fullName).trim().slice(0, 80)}` : '';
  const subject = 'Verify your NOACare professional email';
  const text = [
    `Hello${safeName},`,
    '',
    'Thank you for registering with NOACare.',
    'Verify your email address using the link below:',
    verificationUrl,
    '',
    'Note: Email verification confirms address ownership only and does not replace professional account verification.',
  ].join('\n');
  const html = wrapBrandedHtml({
    heading: 'NOACare',
    subheading: 'Email Address Verification',
    bodyHtml: `<p style="margin:0 0 12px;">Hello${escapeHtml(safeName)},</p>
      <p style="margin:0 0 16px;">Thank you for registering with NOACare. Confirm your email address ownership using the button below:</p>
      <p style="margin:0 0 16px;"><a href="${escapeHtml(verificationUrl)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#0e5e78;color:#ffffff;text-decoration:none;font-weight:600;">Verify email address</a></p>`,
    footerNote: 'Email verification confirms address ownership only and does not replace professional account verification.',
  });
  return sendTransactionalEmail({ to, subject, text, html, env, fetcher });
}

async function sendEmailChangeVerificationEmail({ to, fullName = '', verificationUrl, env = process.env, fetcher = globalThis.fetch }) {
  const safeName = fullName ? ` ${String(fullName).trim().slice(0, 80)}` : '';
  const subject = 'Confirm your new NOACare professional email';
  const text = [
    `Hello${safeName},`,
    '',
    'A request was made to change the professional email address on your NOACare account.',
    'Confirm ownership of this new address using the link below:',
    verificationUrl,
    '',
    'If you did not request this change, ignore this message and review your Account & Security settings.',
  ].join('\n');
  const html = wrapBrandedHtml({
    heading: 'NOACare',
    subheading: 'Professional Email Change Verification',
    bodyHtml: `<p style="margin:0 0 12px;">Hello${escapeHtml(safeName)},</p>
      <p style="margin:0 0 16px;">Confirm ownership of this new professional email address for your NOACare account:</p>
      <p style="margin:0 0 16px;"><a href="${escapeHtml(verificationUrl)}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#0e5e78;color:#ffffff;text-decoration:none;font-weight:600;">Confirm new email</a></p>`,
    footerNote: 'If you did not request this change, ignore this email and change your password in Settings.',
  });
  return sendTransactionalEmail({ to, subject, text, html, env, fetcher });
}

async function sendPasswordChangedNotificationEmail({
  to,
  fullName = '',
  method = 'password change',
  env = process.env,
  fetcher = globalThis.fetch,
}) {
  const safeName = fullName ? ` ${String(fullName).trim().slice(0, 80)}` : '';
  const when = new Date().toISOString();
  const subject = 'NOACare Security Notice: Your password was updated';
  const text = [
    `Hello${safeName},`,
    '',
    `Your NOACare account password was updated via ${method} at ${when}.`,
    'Previous active sessions have been revoked.',
    '',
    `If you did not perform this action, contact ${getFeedbackRecipient(env)} immediately.`,
  ].join('\n');
  const html = wrapBrandedHtml({
    heading: 'NOACare',
    subheading: 'Security Notification',
    bodyHtml: `<p style="margin:0 0 12px;">Hello${escapeHtml(safeName)},</p>
      <p style="margin:0 0 12px;">Your NOACare account password was updated via <strong>${escapeHtml(method)}</strong> on ${escapeHtml(when)}.</p>
      <p style="margin:0;">All previous active sessions have been revoked for your security.</p>`,
    footerNote: `If you did not perform this action, contact ${getFeedbackRecipient(env)} immediately.`,
  });
  return sendTransactionalEmail({ to, subject, text, html, env, fetcher });
}

module.exports = {
  DEFAULT_FEEDBACK_RECIPIENT,
  DEFAULT_SENDER_EMAIL,
  DEFAULT_SENDER_NAME,
  BREVO_ENDPOINT,
  RESEND_ENDPOINT,
  escapeHtml,
  getFeedbackRecipient,
  getEmailProviderConfig,
  wrapBrandedHtml,
  sendTransactionalEmail,
  sendRegistrationVerificationEmail,
  sendEmailChangeVerificationEmail,
  sendPasswordChangedNotificationEmail,
};
