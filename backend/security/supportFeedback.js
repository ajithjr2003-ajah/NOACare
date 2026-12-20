'use strict';

const crypto = require('node:crypto');
const {
  DEFAULT_FEEDBACK_RECIPIENT,
  getFeedbackRecipient,
  getEmailProviderConfig,
  sendTransactionalEmail,
} = require('./emailProvider');

const RECIPIENT = DEFAULT_FEEDBACK_RECIPIENT;
const MAX_SUBJECT_LENGTH = 140;
const MAX_DESCRIPTION_LENGTH = 2000;

const ALLOWED_CATEGORIES = Object.freeze([
  'Bug / Technical Issue',
  'Clinical Workflow / UI',
  'Unit Conversion / Calculator',
  'Settings / Account',
  'General Suggestion',
  'Other',
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_CHAR_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;

// In-memory short-window duplicate guard (supplemented by DB idempotency table when migrated)
const recentSubmissions = new Map();
const DEDUP_WINDOW_MS = 10 * 60 * 1000;

function pruneRecentSubmissions(now = Date.now()) {
  for (const [key, expiresAt] of recentSubmissions.entries()) {
    if (expiresAt <= now) recentSubmissions.delete(key);
  }
}

function clearRecentSubmissionsForTest() {
  recentSubmissions.clear();
}

function containsUnsafePhiOrSecret(text) {
  if (!text) return false;
  const screened = text.normalize('NFKC');
  return Boolean(
    /\b(?:re_[A-Za-z0-9_-]{8,}|sk[-_][A-Za-z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._~-]{8,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9._-]{10,})\b/i.test(screened) ||
    /\b(?:patient\s*(?:name|id|identifier|number)|mrn|uhid|aadhaar|aadhar|password|passcode|api\s*key|access\s*token|secret|date\s*of\s*birth|dob)\s*[:=]\s*\S/i.test(screened)
  );
}

function cleanText(raw, maxLen) {
  if (typeof raw !== 'string' || CONTROL_CHAR_RE.test(raw)) return null;
  const trimmed = raw.replace(/\r\n?/g, '\n').trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  if (containsUnsafePhiOrSecret(trimmed)) return null;
  return trimmed;
}

function cleanMetadataField(raw, fallback = '') {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw !== 'string' || CONTROL_CHAR_RE.test(raw)) return fallback;
  const trimmed = raw.trim().slice(0, 64);
  return /^[A-Za-z0-9._\-+/\s()]+$/.test(trimmed) ? trimmed : fallback;
}

function validateFeedbackPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, message: 'Invalid feedback payload.' };
  }

  const category = typeof body.category === 'string' ? body.category.trim() : '';
  if (!ALLOWED_CATEGORIES.includes(category)) {
    return { valid: false, message: 'Select a valid feedback category.' };
  }

  const subject = cleanText(body.subject, MAX_SUBJECT_LENGTH);
  if (!subject || subject.length < 3) {
    return {
      valid: false,
      message: 'Subject must be 3–140 characters and contain no sensitive patient identifiers or credentials.',
    };
  }

  const description = cleanText(body.description, MAX_DESCRIPTION_LENGTH);
  if (!description || description.length < 10) {
    return {
      valid: false,
      message: 'Description must be 10–2,000 characters and must not include patient records, identifiers, tokens, or credentials.',
    };
  }

  let contactEmail = '';
  if (body.contactEmail !== undefined && body.contactEmail !== null && String(body.contactEmail).trim() !== '') {
    if (typeof body.contactEmail !== 'string') {
      return { valid: false, message: 'Optional contact email must be a valid email address.' };
    }
    contactEmail = body.contactEmail.trim();
    if (contactEmail.length > 254 || !EMAIL_RE.test(contactEmail)) {
      return { valid: false, message: 'Optional contact email must be a valid email address.' };
    }
  }

  let submissionId = typeof body.submissionId === 'string' ? body.submissionId.trim() : '';
  if (!submissionId || !UUID_RE.test(submissionId)) {
    return { valid: false, message: 'A valid UUIDv4 submission identifier is required for duplicate-submission protection.' };
  }

  const applicationVersion = cleanMetadataField(body.applicationVersion, 'unknown');
  const buildId = cleanMetadataField(body.buildId, 'unknown');
  const clinicalEngineVersion = cleanMetadataField(body.clinicalEngineVersion, '');
  const clinicalEvidenceVersion = cleanMetadataField(body.clinicalEvidenceVersion, '');

  return {
    valid: true,
    data: {
      category,
      subject,
      description,
      contactEmail,
      submissionId,
      applicationVersion,
      buildId,
      clinicalEngineVersion,
      clinicalEvidenceVersion,
    },
  };
}

function computeContentFingerprint(userId, data) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({
      userId: String(userId ?? 'anon'),
      category: data.category,
      subject: data.subject.toLowerCase(),
      description: data.description.toLowerCase(),
    }))
    .digest('hex');
}

async function deliverSupportFeedback(body, {
  userId = null,
  env = process.env,
  fetcher = globalThis.fetch,
  pool = null,
} = {}) {
  const validated = validateFeedbackPayload(body);
  if (!validated.valid) {
    return { status: 400, success: false, deliveryStatus: 'REJECTED', message: validated.message };
  }
  const data = validated.data;

  pruneRecentSubmissions();
  const idKey = `id:${data.submissionId}`;
  const contentKey = `hash:${computeContentFingerprint(userId, data)}`;
  if (recentSubmissions.has(idKey) || recentSubmissions.has(contentKey)) {
    return {
      status: 409,
      success: false,
      duplicate: true,
      deliveryStatus: 'DUPLICATE_BLOCKED',
      message: 'This feedback has already been submitted recently. Duplicate submissions are blocked.',
    };
  }

  if (pool && typeof pool.query === 'function') {
    try {
      const dupCheck = await pool.query(
        `SELECT id FROM public.support_feedback_submissions WHERE idempotency_key = $1 LIMIT 1`,
        [data.submissionId]
      );
      if (dupCheck.rowCount > 0) {
        return {
          status: 409,
          success: false,
          duplicate: true,
          deliveryStatus: 'DUPLICATE_BLOCKED',
          message: 'This feedback submission has already been recorded.',
        };
      }
    } catch (err) {
      // Allow environments without migration 002 table (42P01) to still use in-memory deduplication + provider check
      if (err?.code !== '42P01') {
        return {
          status: 503,
          success: false,
          deliveryStatus: 'FAILED',
          message: 'Unable to verify feedback submission uniqueness right now.',
        };
      }
    }
  }

  const providerCfg = getEmailProviderConfig(env);
  if (!providerCfg) {
    return {
      status: 503,
      success: false,
      deliveryStatus: 'NOT_CONFIGURED',
      message: 'Feedback email delivery service is not configured on this server. Configure server email credentials (NOACARE_FEEDBACK_API_KEY) before submitting.',
    };
  }

  const emailSubject = `[NOACare Feedback] ${data.category}: ${data.subject}`;
  const emailBody = [
    'NOACare Application Feedback & Support',
    `Category: ${data.category}`,
    `Subject: ${data.subject}`,
    `Contact Email: ${data.contactEmail || 'Not provided'}`,
    `Application Version: ${data.applicationVersion}`,
    `Build Identifier: ${data.buildId}`,
    ...(data.clinicalEngineVersion ? [`Clinical Engine Version: ${data.clinicalEngineVersion}`] : []),
    ...(data.clinicalEvidenceVersion ? [`Clinical Evidence Version: ${data.clinicalEvidenceVersion}`] : []),
    'Note: Automated privacy filter applied. No patient records, medical values, or auth tokens were attached.',
    '',
    'Description:',
    data.description,
  ].join('\n');

  const recipientEmail = getFeedbackRecipient(env);
  const sendResult = await sendTransactionalEmail({
    to: recipientEmail,
    replyTo: data.contactEmail || '',
    subject: emailSubject,
    text: emailBody,
    idempotencyKey: `noacare-feedback/${data.submissionId}`,
    metadata: {
      category: data.category,
      applicationVersion: data.applicationVersion,
      buildId: data.buildId,
    },
    env,
    fetcher,
  });

  if (!sendResult.ok) {
    if (sendResult.status === 'MISSING_RECEIPT') {
      return {
        status: 502,
        success: false,
        deliveryStatus: 'FAILED',
        message: 'Email provider acceptance receipt could not be confirmed.',
      };
    }
    return {
      status: 502,
      success: false,
      deliveryStatus: 'FAILED',
      message: 'Email provider did not accept the feedback message. Please try again later.',
    };
  }

  const providerMessageId = sendResult.messageId;

  const expiresAt = Date.now() + DEDUP_WINDOW_MS;
  recentSubmissions.set(idKey, expiresAt);
  recentSubmissions.set(contentKey, expiresAt);

  if (pool && typeof pool.query === 'function') {
    try {
      await pool.query(
        `INSERT INTO public.support_feedback_submissions (
           idempotency_key, user_id, category, subject, recipient_email,
           provider_name, provider_message_id, delivery_status, app_version, build_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'SENT', $8, $9)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          data.submissionId,
          userId || null,
          data.category,
          data.subject,
          recipientEmail,
          sendResult.provider || providerCfg.provider,
          providerMessageId,
          data.applicationVersion,
          data.buildId,
        ]
      );
    } catch (err) {
      if (err?.code !== '42P01') {
        // Provider already accepted message; never expose internal error, return accepted status
      }
    }
  }

  return {
    status: 202,
    success: true,
    deliveryStatus: 'ACCEPTED',
    recipient: recipientEmail,
    provider: sendResult.provider || providerCfg.provider,
    messageId: providerMessageId,
    message: 'Feedback sent successfully.',
  };
}

module.exports = {
  RECIPIENT,
  ALLOWED_CATEGORIES,
  MAX_SUBJECT_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  validateFeedbackPayload,
  getEmailProviderConfig,
  deliverSupportFeedback,
  clearRecentSubmissionsForTest,
};
