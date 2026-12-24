const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { PRODUCT_SELECT, detail, meta } = require('../services/serializers');

const page = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(['draft', 'published', 'removed']).optional(),
});

// Fill missing days with zero so charts have a continuous series.
function lastDays(rows, days) {
  const byDate = new Map(rows.map((r) => [r.day, r]));
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    const row = byDate.get(d);
    out.push({ date: d, salesCount: row ? row.n : 0, earningsCents: row ? row.cents : 0 });
  }
  return out;
}

module.exports = ({ db, auth }) => {
  const r = express.Router();
  r.use(auth.requireAuth);

  r.get('/products', validate({ query: page }), (req, res) => {
    const { page: pg, limit, status } = req.valid.query;
    const where = ['p.seller_id = ?'];
    const params = [req.user.id];
    if (status) { where.push('p.status = ?'); params.push(status); }
    const total = db.prepare(`SELECT COUNT(*) n FROM products p WHERE ${where.join(' AND ')}`).get(...params).n;
    const rows = db.prepare(`${PRODUCT_SELECT} WHERE ${where.join(' AND ')} ORDER BY p.updated_at DESC, p.id DESC LIMIT ? OFFSET ?`)
      .all(...params, limit, (pg - 1) * limit);
    res.json({ data: rows.map((x) => detail(x)), meta: meta(pg, limit, total) });
  });

  // BR12: counts only paid order items that belong to this seller.
  r.get('/stats', (req, res) => {
    const id = req.user.id;
    const sales = db.prepare(
      `SELECT COUNT(*) n, COALESCE(SUM(oi.price_cents), 0) cents FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.seller_id = ? AND o.status = 'paid'`
    ).get(id);
    const listings = db.prepare("SELECT COUNT(*) n FROM products WHERE seller_id = ? AND status != 'removed'").get(id).n;
    const rating = db.prepare('SELECT AVG(rating_avg) a FROM products WHERE seller_id = ? AND rating_count > 0').get(id).a || 0;
    const top = db.prepare(
      `SELECT p.id, p.title, COUNT(*) n, SUM(oi.price_cents) cents FROM order_items oi JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id WHERE oi.seller_id = ? AND o.status = 'paid'
       GROUP BY p.id ORDER BY n DESC, cents DESC LIMIT 3`
    ).all(id);
    const days = db.prepare(
      `SELECT date(o.created_at) day, COUNT(*) n, SUM(oi.price_cents) cents FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.seller_id = ? AND o.status = 'paid' AND o.created_at >= datetime('now', '-30 days') GROUP BY day`
    ).all(id);
    res.json({ data: {
      totalSales: sales.n, totalEarningsCents: sales.cents, listings,
      avgRating: Math.round(rating * 10) / 10,
      topProducts: top.map((t) => ({ id: t.id, title: t.title, salesCount: t.n, earningsCents: t.cents })),
      last30Days: lastDays(days, 30),
    } });
  });

  return r;
};
