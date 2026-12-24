const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { unauthorized, forbidden, conflict, invalid } = require('../middleware/errors');
const { userOut } = require('../services/serializers');

const username = z.string().regex(/^[A-Za-z0-9_-]{3,30}$/, 'Use 3 to 30 letters, digits, _ or -');
const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(120);
const password = z.string().min(8, 'Password must be at least 8 characters').max(72, 'Password must be at most 72 characters');

module.exports = ({ db, auth, limiters }) => {
  const r = express.Router();

  const taken = (name, mail, exceptId = 0) => {
    const details = [];
    if (name && db.prepare('SELECT 1 FROM users WHERE username = ? COLLATE NOCASE AND id != ?').get(name, exceptId)) details.push({ field: 'username', message: 'Username is already taken' });
    if (mail && db.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').get(mail, exceptId)) details.push({ field: 'email', message: 'Email is already registered' });
    return details;
  };

  r.post('/register', validate({ body: z.object({ username, email, password }) }), (req, res) => {
    const { username: name, email: mail, password: pw } = req.valid.body;
    const dup = taken(name, mail);
    if (dup.length) throw conflict(dup.map((d) => d.message).join('; '), dup);
    const info = db.prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)')
      .run(name, mail, bcrypt.hashSync(pw, 10));
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ data: { user: userOut(user), token: auth.sign(user) } });
  });

  r.post('/login', limiters.login, validate({ body: z.object({ email, password: z.string().min(1).max(72) }) }), (req, res) => {
    const { email: mail, password: pw } = req.valid.body;
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(mail);
    // Same message for unknown email and wrong password, so accounts cannot be probed.
    if (!user || !bcrypt.compareSync(pw, user.password_hash)) throw unauthorized('Invalid email or password');
    if (user.status !== 'active') throw forbidden('This account is suspended');
    res.json({ data: { user: userOut(user), token: auth.sign(user) } });
  });

  r.get('/me', auth.requireAuth, (req, res) => {
    const id = req.user.id;
    const purchases = db.prepare("SELECT COUNT(*) c FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.user_id = ? AND o.status = 'paid'").get(id).c;
    const listings = db.prepare("SELECT COUNT(*) c FROM products WHERE seller_id = ? AND status != 'removed'").get(id).c;
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    res.json({ data: { user: { ...userOut(user), purchases, listings } } });
  });

  const patchBody = z.object({
    username: username.optional(), email: email.optional(), password: password.optional(),
    currentPassword: z.string().max(72).optional(),
  }).refine((b) => Object.keys(b).some((k) => k !== 'currentPassword'), { message: 'Nothing to update' });

  r.patch('/me', auth.requireAuth, validate({ body: patchBody }), (req, res) => {
    const b = req.valid.body;
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if ((b.password || b.email) && !(b.currentPassword && bcrypt.compareSync(b.currentPassword, user.password_hash))) {
      throw invalid('Validation failed', [{ field: 'currentPassword', message: 'Current password is required and must be correct' }]);
    }
    const dup = taken(b.username, b.email, user.id);
    if (dup.length) throw conflict(dup.map((d) => d.message).join('; '), dup);
    db.prepare('UPDATE users SET username = ?, email = ?, password_hash = ? WHERE id = ?').run(
      b.username ?? user.username, b.email ?? user.email,
      b.password ? bcrypt.hashSync(b.password, 10) : user.password_hash, user.id
    );
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    // Changing the password ends every older session, so hand this one a fresh token.
    res.json({ data: { user: userOut(updated), ...(b.password ? { token: auth.sign(updated) } : {}) } });
  });

  return r;
};
