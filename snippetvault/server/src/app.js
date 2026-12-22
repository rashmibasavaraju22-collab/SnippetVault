const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

function createApp(db, { jwtSecret = process.env.JWT_SECRET || 'dev-secret-change-me' } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  // ---------- helpers ----------
  const sign = (user) => jwt.sign({ id: user.id, username: user.username }, jwtSecret, { expiresIn: '7d' });

  function auth(req, res, next) {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    try {
      req.user = jwt.verify(token, jwtSecret);
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  }

  const tagsFor = db.prepare(
    `SELECT t.name FROM tags t JOIN snippet_tags st ON st.tag_id = t.id WHERE st.snippet_id = ? ORDER BY t.name`
  );
  const toSnippet = (r) => ({
    ...r,
    is_favorite: !!r.is_favorite,
    headers: r.headers ? safeJson(r.headers) : null,
    tags: tagsFor.all(r.id).map((t) => t.name),
  });
  function safeJson(s) { try { return JSON.parse(s); } catch { return s; } }

  function validate(body, partial = false) {
    const errors = [];
    const b = body || {};
    if (!partial || 'title' in b) {
      if (typeof b.title !== 'string' || !b.title.trim()) errors.push('title is required');
      else if (b.title.length > 200) errors.push('title must be at most 200 characters');
    }
    if ('type' in b && !['code', 'api'].includes(b.type)) errors.push("type must be 'code' or 'api'");
    if (b.type === 'api' || (b.method != null && b.method !== '')) {
      if (b.method != null && !METHODS.includes(String(b.method).toUpperCase())) errors.push('invalid HTTP method');
    }
    if ('tags' in b && !(Array.isArray(b.tags) && b.tags.every((t) => typeof t === 'string'))) errors.push('tags must be an array of strings');
    return errors;
  }

  function setTags(snippetId, userId, tags = []) {
    db.prepare('DELETE FROM snippet_tags WHERE snippet_id = ?').run(snippetId);
    const clean = [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
    for (const name of clean) {
      db.prepare('INSERT OR IGNORE INTO tags (user_id, name) VALUES (?, ?)').run(userId, name);
      const tag = db.prepare('SELECT id FROM tags WHERE user_id = ? AND name = ?').get(userId, name);
      db.prepare('INSERT OR IGNORE INTO snippet_tags (snippet_id, tag_id) VALUES (?, ?)').run(snippetId, tag.id);
    }
  }

  const headersToText = (h) => (h == null || h === '' ? null : typeof h === 'string' ? h : JSON.stringify(h));

  // ---------- auth ----------
  app.post('/api/auth/register', (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || username.trim().length < 3) return res.status(400).json({ error: 'Username must be at least 3 characters' });
    if (typeof password !== 'string' || password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    const name = username.trim();
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(name)) return res.status(409).json({ error: 'Username already taken' });
    const info = db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(name, bcrypt.hashSync(password, 10));
    const user = { id: info.lastInsertRowid, username: name };
    res.status(201).json({ token: sign(user), user });
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    const row = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username || '').trim());
    if (!row || !bcrypt.compareSync(String(password || ''), row.password_hash)) return res.status(401).json({ error: 'Invalid username or password' });
    const user = { id: row.id, username: row.username };
    res.json({ token: sign(user), user });
  });

  app.get('/api/auth/me', auth, (req, res) => res.json({ user: { id: req.user.id, username: req.user.username } }));

  // ---------- snippets ----------
  app.get('/api/snippets', auth, (req, res) => {
    const { q, language, tag, type, favorite } = req.query;
    const where = ['s.user_id = ?'];
    const params = [req.user.id];
    if (q) {
      where.push('(s.title LIKE ? OR s.description LIKE ? OR s.code LIKE ? OR s.url LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    if (language) { where.push('s.language = ?'); params.push(language); }
    if (type) { where.push('s.type = ?'); params.push(type); }
    if (favorite === 'true' || favorite === '1') where.push('s.is_favorite = 1');
    if (tag) {
      where.push('EXISTS (SELECT 1 FROM snippet_tags st JOIN tags t ON t.id = st.tag_id WHERE st.snippet_id = s.id AND t.name = ?)');
      params.push(String(tag).toLowerCase());
    }
    const rows = db.prepare(`SELECT s.* FROM snippets s WHERE ${where.join(' AND ')} ORDER BY s.updated_at DESC, s.id DESC`).all(...params);
    res.json(rows.map(toSnippet));
  });

  app.get('/api/snippets/:id', auth, (req, res) => {
    const row = db.prepare('SELECT * FROM snippets WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!row) return res.status(404).json({ error: 'Snippet not found' });
    res.json(toSnippet(row));
  });

  app.post('/api/snippets', auth, (req, res) => {
    const errors = validate(req.body);
    if (errors.length) return res.status(400).json({ error: errors.join('; '), errors });
    const b = req.body;
    const type = b.type || 'code';
    const info = db.prepare(
      `INSERT INTO snippets (user_id, title, description, type, language, code, method, url, headers, is_favorite)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      req.user.id, b.title.trim(), b.description || '', type, b.language || (type === 'api' ? 'json' : 'text'),
      b.code || '', type === 'api' ? String(b.method || 'GET').toUpperCase() : null,
      type === 'api' ? b.url || '' : null, type === 'api' ? headersToText(b.headers) : null, b.is_favorite ? 1 : 0
    );
    setTags(info.lastInsertRowid, req.user.id, b.tags);
    res.status(201).json(toSnippet(db.prepare('SELECT * FROM snippets WHERE id = ?').get(info.lastInsertRowid)));
  });

  app.put('/api/snippets/:id', auth, (req, res) => {
    const existing = db.prepare('SELECT * FROM snippets WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!existing) return res.status(404).json({ error: 'Snippet not found' });
    const errors = validate(req.body, true);
    if (errors.length) return res.status(400).json({ error: errors.join('; '), errors });
    const b = req.body;
    const type = b.type ?? existing.type;
    db.prepare(
      `UPDATE snippets SET title=?, description=?, type=?, language=?, code=?, method=?, url=?, headers=?, is_favorite=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`
    ).run(
      (b.title ?? existing.title).trim(), b.description ?? existing.description, type, b.language ?? existing.language,
      b.code ?? existing.code,
      type === 'api' ? String(b.method ?? existing.method ?? 'GET').toUpperCase() : null,
      type === 'api' ? b.url ?? existing.url ?? '' : null,
      type === 'api' ? ('headers' in b ? headersToText(b.headers) : existing.headers) : null,
      'is_favorite' in b ? (b.is_favorite ? 1 : 0) : existing.is_favorite, existing.id
    );
    if ('tags' in b) setTags(existing.id, req.user.id, b.tags);
    res.json(toSnippet(db.prepare('SELECT * FROM snippets WHERE id = ?').get(existing.id)));
  });

  app.patch('/api/snippets/:id/favorite', auth, (req, res) => {
    const r = db.prepare('UPDATE snippets SET is_favorite = 1 - is_favorite WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
    if (!r.changes) return res.status(404).json({ error: 'Snippet not found' });
    res.json(toSnippet(db.prepare('SELECT * FROM snippets WHERE id = ?').get(req.params.id)));
  });

  app.delete('/api/snippets/:id', auth, (req, res) => {
    const r = db.prepare('DELETE FROM snippets WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
    if (!r.changes) return res.status(404).json({ error: 'Snippet not found' });
    db.prepare('DELETE FROM tags WHERE user_id = ? AND id NOT IN (SELECT tag_id FROM snippet_tags)').run(req.user.id);
    res.status(204).end();
  });

  // ---------- meta ----------
  app.get('/api/tags', auth, (req, res) => {
    res.json(db.prepare(
      `SELECT t.name, COUNT(st.snippet_id) AS count FROM tags t LEFT JOIN snippet_tags st ON st.tag_id = t.id
       WHERE t.user_id = ? GROUP BY t.id ORDER BY t.name`
    ).all(req.user.id));
  });

  app.get('/api/stats', auth, (req, res) => {
    const id = req.user.id;
    res.json({
      total: db.prepare('SELECT COUNT(*) c FROM snippets WHERE user_id=?').get(id).c,
      api: db.prepare("SELECT COUNT(*) c FROM snippets WHERE user_id=? AND type='api'").get(id).c,
      favorites: db.prepare('SELECT COUNT(*) c FROM snippets WHERE user_id=? AND is_favorite=1').get(id).c,
      languages: db.prepare('SELECT language, COUNT(*) count FROM snippets WHERE user_id=? GROUP BY language ORDER BY count DESC').all(id),
    });
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, next) => { // eslint-disable-line
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });
  return app;
}

module.exports = { createApp };
