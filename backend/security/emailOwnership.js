'use strict';
const crypto = require('node:crypto');
const { generateSixDigitOtp, constantTimeHexEqual } = require('./passwordRecoveryOtp');
const { sendTransactionalEmail, wrapBrandedHtml } = require('./emailProvider');

// The scope limits sends even if the applicant changes the rest of the form.
// The proof additionally binds the exact form and server-generated challenge.
async function withVerifiedAddress({pool, res, purpose, owner, email, fields, body}, write) {
  res.set('Cache-Control', 'no-store');
  const secret = process.env.JWT_SECRET;
  if (!secret) return res.status(503).json({success:false, message:'Email verification unavailable.'});
  const mac = (...values) => crypto.createHmac('sha256', secret)
    .update(JSON.stringify(['email-ownership-v1', purpose, ...values])).digest('hex');
  const scope = mac('scope', owner);
  const proof = (id, code) => mac('proof', scope, email, fields, id, code);
  if (!body.challengeId) {
    const id = crypto.randomUUID();
    const code = generateSixDigitOtp();
    const issue = await pool.query(
      `INSERT INTO public.email_ownership_challenges AS c (scope_key,challenge_id,proof)
       VALUES ($1,$2,$3)
       ON CONFLICT (scope_key) DO UPDATE SET
         challenge_id=EXCLUDED.challenge_id, proof=EXCLUDED.proof,
         issued_at=now(), attempts=0, consumed=false,
         send_count=CASE WHEN c.window_start <= now()-interval '1 hour' THEN 1 ELSE c.send_count+1 END,
         window_start=CASE WHEN c.window_start <= now()-interval '1 hour' THEN now() ELSE c.window_start END
       WHERE c.issued_at <= now()-interval '60 seconds'
         AND (c.send_count < 5 OR c.window_start <= now()-interval '1 hour')
       RETURNING challenge_id`, [scope,id,proof(id,code)]);
    if (!issue.rowCount) return res.status(429).json({success:false,message:'Wait at least one minute before resending. Limit: five codes per hour.'});
    const subject = purpose === 'register' ? 'Verify your NOACare registration' : 'Verify your new NOACare email';
    const note = 'Expires in 5 minutes. Never share this code. If you did not request it, ignore this email.';
    const receipt = await sendTransactionalEmail({to:email, subject, idempotencyKey:id,
      text:subject+'\n\nVerification code: '+code+'\n'+note,
      html:wrapBrandedHtml({heading:subject,bodyHtml:'<p>Your verification code</p><strong style="font-size:28px;letter-spacing:4px">'+code+'</strong>',footerNote:note})});
    if (!receipt.ok) {
      await pool.query('UPDATE public.email_ownership_challenges SET consumed=true WHERE challenge_id=$1',[id]);
      return res.status(502).json({success:false,message:'Could not send the verification code. Retry in one minute.'});
    }
    return res.status(202).json({success:true,verificationRequired:true,challengeId:id});
  }
  const id = body.challengeId;
  const code = body.verificationCode;
  const invalid = () => res.status(400).json({success:false,message:'Invalid or expired code. Use the latest code or request a new one.'});
  if (typeof id !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id) ||
      typeof code !== 'string' || !/^\d{6}$/.test(code)) return invalid();
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const result = await db.query(
      `UPDATE public.email_ownership_challenges SET attempts=attempts+1
       WHERE scope_key=$1 AND challenge_id=$2 AND NOT consumed AND attempts < 5
       AND issued_at > clock_timestamp()-interval '5 minutes' RETURNING proof`,[scope,id]);
    if (!result.rowCount || !constantTimeHexEqual(result.rows[0].proof,proof(id,code))) {
      await db.query('COMMIT');
      return invalid();
    }
    await db.query('UPDATE public.email_ownership_challenges SET consumed=true WHERE challenge_id=$1',[id]);
    const saved = await write(db);
    await db.query('COMMIT');
    return saved;
  } catch (error) {
    await db.query('ROLLBACK').catch(()=>{});
    throw error;
  } finally { db.release(); }
}
module.exports = { withVerifiedAddress };
