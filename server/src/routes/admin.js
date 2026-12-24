const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { notFound, conflict } = require('../middleware/errors');
const { PRODUCT_SELECT, detail, userOut, meta } = require('../services/serializers');

const id = z.object({ id: z.coerce.number().int().positive() });
const page = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
const like = (s) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;

module.exports = ({ db, auth }) => {
  const r = express.Router();
  r.use(auth.requireAuth, auth.requireAdmin);

  r.get('/stats', (req, res) => {
    const n = (sql) => db.prepare(sql).get().n;
    const days = db.prepare(
      `SELECT date(created_at) day, COUNT(*) n, SUM(total_cents) cents FROM orders
       WHERE status = 'paid' AND created_at >= datetime('now', '-30 days') GROUP BY day`
    ).all();
    const byDay = new Map(days.map((d) => [d.day, d]));
    const series = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      series.push({ date: d, orders: byDay.get(d)?.n ?? 0, revenueCents: byDay.get(d)?.cents ?? 0 });
    }
    res.json({ data: {
      users: n('SELECT COUNT(*) n FROM users'),
      products: n("SELECT COUNT(*) n FROM products WHERE status = 'published'"),
      orders: n("SELECT COUNT(*) n FROM orders WHERE status = 'paid'"),
      revenueCents: n("SELECT COALESCE(SUM(total_cents), 0) n FROM orders WHERE status = 'paid'"),
      topSellers: db.prepare(
        `SELECT u.id, u.username, COUNT(*) sales, SUM(oi.price_cents) cents FROM order_items oi JOIN users u ON u.id = oi.seller_id
         JOIN orders o ON o.id = oi.order_id WHERE o.status = 'paid' GROUP BY u.id ORDER BY cents DESC LIMIT 5`
      ).all().map((s) => ({ id: s.id, username: s.username, sales: s.sales, earningsCents: s.cents })),
      last30Days: series,
    } });
  });

  r.get('/users', validate({ query: z.object({ ...page, q: z.string().trim().max(60).optional(), status: z.enum(['active', 'suspended']).optional() }) }), (req, res) => {
    const { page: pg, limit, q, status } = req.valid.query;
    const where = ['1=1'];
    const params = [];
    if (q) { where.push("(username LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')"); params.push(like(q), like(q)); }
    if (status) { where.push('status = ?'); params.push(status); }
    const total = db.prepare(`SELECT COUNT(*) n FROM users WHERE ${where.join(' AND ')}`).get(...params).n;
    const rows = db.prepare(`SELECT * FROM users WHERE ${where.join(' AND ')} ORDER BY id LIMIT ? OFFSET ?`).all(...params, limit, (pg - 1) * limit);
    res.json({ data: rows.map(userOut), meta: meta(pg, limit, total) });
  });

  // BR14: there must always be at least one active admin.
  r.patch('/users/:id', validate({ params: id, body: z.object({ role: z.enum(['user', 'admin']).optional(), status: z.enum(['active', 'suspended']).optional() }).refine((b) => b.role || b.status, { message: 'Nothing to update' }) }), (req, res) => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.valid.params.id);
    if (!u) throw notFound('User not found');
    const { role = u.role, status = u.status } = req.valid.body;
    const losesAdmin = u.role === 'admin' && u.status === 'active' && (role !== 'admin' || status !== 'active');
    if (losesAdmin && db.prepare("SELECT COUNT(*) n FROM users WHERE role = 'admin' AND status = 'active'").get().n <= 1) {
      throw conflict('There must be at least one active admin');
    }
    db.prepare('UPDATE users SET role = ?, status = ? WHERE id = ?').run(role, status, u.id);
    res.json({ data: userOut(db.prepare('SELECT * FROM users WHERE id = ?').get(u.id)) });
  });

  r.get('/products', validate({ query: z.object({ ...page, status: z.enum(['draft', 'published', 'removed']).optional(), q: z.string().trim().max(60).optional() }) }), (req, res) => {
    const { page: pg, limit, status, q } = req.valid.query;
    const where = ['1=1'];
    const params = [];
    if (status) { where.push('p.status = ?'); params.push(status); }
    if (q) { where.push("p.title LIKE ? ESCAPE '\\'"); params.push(like(q)); }
    const total = db.prepare(`SELECT COUNT(*) n FROM products p WHERE ${where.join(' AND ')}`).get(...params).n;
    const rows = db.prepare(`${PRODUCT_SELECT} WHERE ${where.join(' AND ')} ORDER BY p.id DESC LIMIT ? OFFSET ?`).all(...params, limit, (pg - 1) * limit);
    res.json({ data: rows.map((x) => detail(x)), meta: meta(pg, limit, total) });
  });

  r.patch('/products/:id', validate({ params: id, body: z.object({ status: z.enum(['published', 'removed']) }) }), (req, res) => {
    const info = db.prepare("UPDATE products SET status = ?, updated_at = datetime('now') WHERE id = ?").run(req.valid.body.status, req.valid.params.id);
    if (!info.changes) throw notFound('Product not found');
    if (req.valid.body.status === 'removed') db.prepare('DELETE FROM cart_items WHERE product_id = ?').run(req.valid.params.id);
    res.json({ data: detail(db.prepare(`${PRODUCT_SELECT} WHERE p.id = ?`).get(req.valid.params.id)) });
  });

  return r;
};
