/**
 * rateLimiter.js — Rate limiting for public API endpoints.
 *
 * Prevents abuse by limiting how many requests a single IP can make
 * per time window. In production, tighten these limits and add
 * authentication before exposing the API publicly.
 */
const rateLimit = require('express-rate-limit')

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,  // 15 minutes
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
})

module.exports = { apiLimiter }
