const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { notFound, forbidden, conflict } = require('../middleware/errors');
const { loadCart } = require('../services/checkout');
const { hasPurchased } = require('../services/entitlement');

module.exports = ({ db, auth }) => {
  const r = express.Router();
  r.use(auth.requireAuth);

  r.get('/', (req, res) => res.json({ data: loadCart(db, req.user.id) }));

  r.post('/items', validate({ body: z.object({ productId: z.number().int().positive() }) }), (req, res) => {
    const { productId } = req.valid.body;
    const p = db.prepare('SELECT p.id, p.seller_id, p.status, u.status AS seller_status FROM products p JOIN users u ON u.id = p.seller_id WHERE p.id = ?').get(productId);
    if (!p) throw notFound('Product not found');
    if (p.status !== 'published' || p.seller_status !== 'active') throw conflict('This snippet is not available for sale');
    if (p.seller_id === req.user.id) throw forbidden('You cannot buy your own snippet');       // BR3
    if (hasPurchased(db, req.user.id, productId)) throw conflict('You already own this snippet'); // BR4
    if (db.prepare('SELECT 1 FROM cart_items WHERE user_id = ? AND product_id = ?').get(req.user.id, productId)) {
      throw conflict('This snippet is already in your cart');
    }
    db.prepare('INSERT INTO cart_items (user_id, product_id) VALUES (?, ?)').run(req.user.id, productId);
    res.status(201).json({ data: loadCart(db, req.user.id) });
  });

  r.delete('/items/:productId', validate({ params: z.object({ productId: z.coerce.number().int().positive() }) }), (req, res) => {
    const info = db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(req.user.id, req.valid.params.productId);
    if (!info.changes) throw notFound('That item is not in your cart');
    res.status(204).end();
  });

  r.delete('/', (req, res) => {
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.user.id);
    res.status(204).end();
  });

  return r;
};
