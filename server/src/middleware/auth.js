const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { unauthorized, forbidden } = require('./errors');

// A short fingerprint of the stored password hash. It goes into every token, so changing the password
// makes all older tokens stop working (the fingerprint no longer matches).
const fingerprint = (passwordHash) => crypto.createHash('sha256').update(passwordHash).digest('base64url').slice(0, 16);

function makeAuth(db, secret) {
  const findUser = db.prepare('SELECT id, username, email, role, status, password_hash FROM users WHERE id = ?');

  function load(req) {
    const header = req.headers.authorization || '';
    if (!header) return null;
    if (!header.startsWith('Bearer ')) throw unauthorized('Malformed Authorization header');
    let payload;
    try {
      payload = jwt.verify(header.slice(7), secret);
    } catch {
      throw unauthorized('Invalid or expired token');
    }
    const user = findUser.get(payload.sub);
    if (!user) throw unauthorized('Account no longer exists');
    // Re-checked on every request so a suspension takes effect immediately.
    if (user.status !== 'active') throw forbidden('This account is suspended');
    // A token issued before the last password change is no longer valid.
    if (payload.pv !== fingerprint(user.password_hash)) throw unauthorized('Your session has ended. Please log in again.');
    const { password_hash: _omit, ...safe } = user; // never keep the hash on req.user
    return safe;
  }

  return {
    optionalAuth(req, res, next) { req.user = load(req); next(); },
    requireAuth(req, res, next) {
      const user = load(req);
      if (!user) throw unauthorized();
      req.user = user;
      next();
    },
    requireAdmin(req, res, next) {
      if (!req.user || req.user.role !== 'admin') throw forbidden('Admin access required');
      next();
    },
    sign: (user) => jwt.sign({ sub: user.id, role: user.role, pv: fingerprint(user.password_hash) }, secret, { expiresIn: '7d' }),
  };
}

module.exports = { makeAuth };
