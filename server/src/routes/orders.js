const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { notFound } = require('../middleware/errors');
const { checkout, loadOrder } = require('../services/checkout');
const { meta } = require('../services/serializers');

const page = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  q: z.string().trim().max(100).optional(),
});
const payment = z.object({
  cardNumber: z.string().regex(/^[0-9 ]{12,23}$/, 'Card number must be 12 to 19 digits'),
  expiry: z.string().regex(/^(0[1-9]|1[0-2])\/\d{2}$/, 'Use MM/YY').refine((v) => {
    const [mm, yy] = v.split('/').map(Number);
    const end = new Date(2000 + yy, mm, 1); // first day after the expiry month
    return end > new Date();
  }, 'This card has expired'),
  cvc: z.string().regex(/^\d{3,4}$/, 'CVC must be 3 or 4 digits'),
  name: z.string().trim().min(2).max(80),
});

module.exports = ({ db, auth }) => {
  const r = express.Router();
  r.post('/checkout', auth.requireAuth, validate({ body: z.object({ payment: payment.optional() }) }), (req, res) => {
    const orderId = checkout(db, req.user.id, req.valid.body.payment);
    res.status(201).json({ data: loadOrder(db, orderId) });
  });

  r.get('/orders', auth.requireAuth, validate({ query: page }), (req, res) => {
    const { page: pg, limit } = req.valid.query;
    const total = db.prepare("SELECT COUNT(*) n FROM orders WHERE user_id = ? AND status = 'paid'").get(req.user.id).n;
    const ids = db.prepare("SELECT id FROM orders WHERE user_id = ? AND status = 'paid' ORDER BY id DESC LIMIT ? OFFSET ?")
      .all(req.user.id, limit, (pg - 1) * limit);
    res.json({ data: ids.map((o) => loadOrder(db, o.id)), meta: meta(pg, limit, total) });
  });

  r.get('/orders/:id', auth.requireAuth, validate({ params: z.object({ id: z.coerce.number().int().positive() }) }), (req, res) => {
    const own = db.prepare('SELECT id FROM orders WHERE id = ? AND user_id = ?').get(req.valid.params.id, req.user.id);
    if (!own) throw notFound('Order not found');
    res.json({ data: loadOrder(db, own.id) });
  });

  r.get('/me/library', auth.requireAuth, validate({ query: page }), (req, res) => {
    const { page: pg, limit, q } = req.valid.query;
    const where = ["o.user_id = ?", "o.status = 'paid'"];
    const params = [req.user.id];
    if (q) { where.push("(p.title LIKE ? ESCAPE '\\' OR p.language LIKE ? ESCAPE '\\')"); const l = `%${q.replace(/[\\%_]/g, '\\$&')}%`; params.push(l, l); }
    const from = `FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id
                  WHERE ${where.join(' AND ')}`;
    const total = db.prepare(`SELECT COUNT(*) n ${from}`).get(...params).n;
    const rows = db.prepare(
      `SELECT p.id, p.title, p.language, p.description, oi.price_cents AS paid_cents, o.created_at AS purchased_at ${from}
       ORDER BY o.id DESC LIMIT ? OFFSET ?`
    ).all(...params, limit, (pg - 1) * limit);
    res.json({
      data: rows.map((x) => ({ id: x.id, title: x.title, language: x.language, description: x.description, paidCents: x.paid_cents, purchasedAt: x.purchased_at })),
      meta: meta(pg, limit, total),
    });
  });

  return r;
};
