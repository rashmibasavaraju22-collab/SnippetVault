const rateLimit = require('express-rate-limit');

const handler = (req, res) =>
  res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later' } });

function makeLimiters({ enabled = true, loginLimit = 10, apiLimit = 300 } = {}) {
  const pass = (req, res, next) => next();
  if (!enabled) return { api: pass, login: pass };
  const base = { windowMs: 15 * 60 * 1000, standardHeaders: 'draft-7', legacyHeaders: false, handler };
  return {
    api: rateLimit({ ...base, limit: apiLimit }),
    login: rateLimit({ ...base, limit: loginLimit, skipSuccessfulRequests: true }),
  };
}

module.exports = { makeLimiters };
