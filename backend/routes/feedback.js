'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const pool = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');
const { createCookieCsrfProtection } = require('../security/csrfProtection');
const { deliverSupportFeedback } = require('../security/supportFeedback');

const router = express.Router();

const feedbackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `feedback:${req.user?.id || req.ip}`,
  message: {
    success: false,
    deliveryStatus: 'RATE_LIMITED',
    message: 'Too many feedback requests. Please wait before submitting again.',
  },
});

router.post(
  '/',
  authMiddleware,
  createCookieCsrfProtection(),
  feedbackLimiter,
  async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const result = await deliverSupportFeedback(req.body, {
      userId: req.user?.id || null,
      env: process.env,
      pool,
    });
    return res.status(result.status).json(result);
  }
);

module.exports = router;
