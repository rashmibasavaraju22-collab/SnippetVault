const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { notFound, forbidden, conflict } = require('../middleware/errors');
const { hasPurchased } = require('../services/entitlement');
const { recalcRating } = require('../services/ratings');
const { meta } = require('../services/serializers');

const id = z.object({ id: z.coerce.number().int().positive() });
const body = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(1000).default('') });
const page = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(50).default(10) });

const out = (r) => ({ id: r.id, productId: r.product_id, rating: r.rating, comment: r.comment, createdAt: r.created_at, updatedAt: r.updated_at, user: { id: r.user_id, username: r.username } });
const SELECT = 'SELECT r.*, u.username FROM reviews r JOIN users u ON u.id = r.user_id';

module.exports = ({ db, auth }) => {
  const r = express.Router();

  r.get('/products/:id/reviews', validate({ params: id, query: page }), (req, res) => {
    const pid = req.valid.params.id;
    const product = db.prepare("SELECT id FROM products WHERE id = ? AND status != 'draft'").get(pid);
    if (!product) throw notFound('Product not found');
    const { page: pg, limit } = req.valid.query;
    const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const d of db.prepare('SELECT rating, COUNT(*) n FROM reviews WHERE product_id = ? GROUP BY rating').all(pid)) dist[d.rating] = d.n;
    const count = Object.values(dist).reduce((a, b) => a + b, 0);
    const avg = count ? Object.entries(dist).reduce((s, [k, n]) => s + Number(k) * n, 0) / count : 0;
    const rows = db.prepare(`${SELECT} WHERE r.product_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`).all(pid, limit, (pg - 1) * limit);
    res.json({ data: rows.map(out), summary: { avg: Math.round(avg * 10) / 10, count, distribution: dist }, meta: meta(pg, limit, count) });
  });

  r.post('/products/:id/reviews', auth.requireAuth, validate({ params: id, body }), (req, res) => {
    const pid = req.valid.params.id;
    if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(pid)) throw notFound('Product not found');
    if (!hasPurchased(db, req.user.id, pid)) throw forbidden('Only buyers can review a snippet'); // BR9
    if (db.prepare('SELECT 1 FROM reviews WHERE product_id = ? AND user_id = ?').get(pid, req.user.id)) {
      throw conflict('You already reviewed this snippet. Edit your review instead.');
    }
    const info = db.prepare('INSERT INTO reviews (product_id, user_id, rating, comment) VALUES (?, ?, ?, ?)')
      .run(pid, req.user.id, req.valid.body.rating, req.valid.body.comment);
    recalcRating(db, pid);
    res.status(201).json({ data: out(db.prepare(`${SELECT} WHERE r.id = ?`).get(info.lastInsertRowid)) });
  });

  r.put('/reviews/:id', auth.requireAuth, validate({ params: id, body }), (req, res) => {
    const row = db.prepare('SELECT * FROM reviews WHERE id = ? AND user_id = ?').get(req.valid.params.id, req.user.id);
    if (!row) throw notFound('Review not found');
    db.prepare("UPDATE reviews SET rating = ?, comment = ?, updated_at = datetime('now') WHERE id = ?")
      .run(req.valid.body.rating, req.valid.body.comment, row.id);
    recalcRating(db, row.product_id);
    res.json({ data: out(db.prepare(`${SELECT} WHERE r.id = ?`).get(row.id)) });
  });

  r.delete('/reviews/:id', auth.requireAuth, validate({ params: id }), (req, res) => {
    const row = db.prepare('SELECT * FROM reviews WHERE id = ?').get(req.valid.params.id);
    if (!row || (row.user_id !== req.user.id && req.user.role !== 'admin')) throw notFound('Review not found');
    db.prepare('DELETE FROM reviews WHERE id = ?').run(row.id);
    recalcRating(db, row.product_id);
    res.status(204).end();
  });

  return r;
};
