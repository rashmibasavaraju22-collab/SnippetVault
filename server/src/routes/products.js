const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { notFound, forbidden, invalid } = require('../middleware/errors');
const { LANGUAGES, EXT, PRODUCT_SELECT, card, detail, setTags, getProduct, meta } = require('../services/serializers');
const { canSeeCode, hasPurchased } = require('../services/entitlement');
const { slugify } = require('../db');

const id = z.object({ id: z.coerce.number().int().positive() });
const tag = z.string().trim().toLowerCase().regex(/^[a-z0-9+#.-]{1,24}$/, 'Tags are 1 to 24 characters: a-z, 0-9, + # . -');
const language = z.enum(LANGUAGES);

const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  language: z.string().trim().max(30).optional(),
  tag: z.string().trim().toLowerCase().max(24).optional(),
  seller: z.string().trim().max(30).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  minRating: z.coerce.number().min(1).max(5).optional(),
  free: z.enum(['true', 'false']).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'rating', 'popular']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
}).refine((q) => q.minPrice == null || q.maxPrice == null || q.minPrice <= q.maxPrice, {
  message: 'minPrice must not be greater than maxPrice', path: ['minPrice'],
});

// Sort is picked from a fixed map, never interpolated from user input.
const SORTS = {
  newest: 'p.created_at DESC, p.id DESC',
  price_asc: 'p.price_cents ASC, p.id DESC',
  price_desc: 'p.price_cents DESC, p.id DESC',
  rating: 'p.rating_avg DESC, p.rating_count DESC, p.id DESC',
  popular: 'p.sales_count DESC, p.id DESC',
};
const like = (s) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;

// Fields shared by create and update. Defaults live only on create, so a partial PUT never resets anything.
const fields = {
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(2000),
  language,
  categoryId: z.number().int().positive(),
  priceCents: z.number().int().min(0, 'Price cannot be negative').max(50000, 'Price can be at most $500.00 (50000 cents)'),
  code: z.string().min(1).max(50000),
  tags: z.array(tag).max(8),
  status: z.enum(['draft', 'published']),
};
const createBody = z.object({ ...fields, tags: fields.tags.default([]), status: fields.status.default('published') });
const updateBody = z.object(fields).partial().refine((b) => Object.keys(b).length > 0, { message: 'Nothing to update' });

module.exports = ({ db, auth }) => {
  const r = express.Router();

  const ensureCategory = (categoryId) => {
    if (!db.prepare('SELECT 1 FROM categories WHERE id = ?').get(categoryId)) {
      throw invalid('Validation failed', [{ field: 'categoryId', message: 'Category does not exist' }]);
    }
  };

  r.get('/categories', (req, res) => {
    res.json({ data: db.prepare(
      `SELECT c.id, c.name, c.slug,
         (SELECT COUNT(*) FROM products p JOIN users u ON u.id = p.seller_id
           WHERE p.category_id = c.id AND p.status = 'published' AND u.status = 'active') AS productCount
       FROM categories c ORDER BY c.name`
    ).all() });
  });

  r.get('/products', validate({ query: listQuery }), (req, res) => {
    const q = req.valid.query;
    const where = ["p.status = 'published'", "u.status = 'active'"];
    const params = [];
    if (q.q) {
      where.push(`(p.title LIKE ? ESCAPE '\\' OR p.description LIKE ? ESCAPE '\\' OR EXISTS
        (SELECT 1 FROM product_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.product_id = p.id AND t.name LIKE ? ESCAPE '\\'))`);
      params.push(like(q.q), like(q.q), like(q.q));
    }
    if (q.category) { where.push('c.slug = ?'); params.push(q.category); }
    if (q.language) { where.push('p.language = ?'); params.push(q.language); }
    if (q.seller) { where.push('u.username = ? COLLATE NOCASE'); params.push(q.seller); }
    if (q.tag) {
      where.push('EXISTS (SELECT 1 FROM product_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.product_id = p.id AND t.name = ?)');
      params.push(q.tag);
    }
    if (q.minPrice != null) { where.push('p.price_cents >= ?'); params.push(q.minPrice); }
    if (q.maxPrice != null) { where.push('p.price_cents <= ?'); params.push(q.maxPrice); }
    if (q.minRating != null) { where.push('p.rating_avg >= ?'); params.push(q.minRating); }
    if (q.free === 'true') where.push('p.price_cents = 0');
    const clause = `WHERE ${where.join(' AND ')}`;
    const total = db.prepare(`SELECT COUNT(*) AS n FROM products p JOIN categories c ON c.id = p.category_id JOIN users u ON u.id = p.seller_id ${clause}`).get(...params).n;
    const rows = db.prepare(`${PRODUCT_SELECT} ${clause} ORDER BY ${SORTS[q.sort]} LIMIT ? OFFSET ?`)
      .all(...params, q.limit, (q.page - 1) * q.limit);
    res.json({ data: rows.map(card), meta: meta(q.page, q.limit, total) });
  });

  r.get('/products/:id', auth.optionalAuth, validate({ params: id }), (req, res) => {
    const row = getProduct(db, req.valid.params.id);
    const isOwner = row && req.user && (req.user.id === row.seller_id || req.user.role === 'admin');
    const seller = row && db.prepare('SELECT status FROM users WHERE id = ?').get(row.seller_id);
    if (!row || (!isOwner && (row.status !== 'published' || seller.status !== 'active'))) throw notFound('Product not found');
    const owned = !!req.user && hasPurchased(db, req.user.id, row.id);
    res.json({ data: {
      ...detail(row, { includeCode: isOwner }),
      owned, isSeller: !!req.user && req.user.id === row.seller_id,
    } });
  });

  // Full code: BR2.
  const entitled = (req) => {
    const row = getProduct(db, req.valid.params.id);
    if (!row || (row.status === 'draft' && row.seller_id !== req.user.id && req.user.role !== 'admin')) throw notFound('Product not found');
    if (!canSeeCode(db, req.user, row)) throw forbidden('Buy this snippet to see the full code');
    return row;
  };

  r.get('/products/:id/code', auth.requireAuth, validate({ params: id }), (req, res) => {
    const row = entitled(req);
    res.json({ data: { id: row.id, title: row.title, language: row.language, code: row.code } });
  });

  r.get('/products/:id/download', auth.requireAuth, validate({ params: id }), (req, res) => {
    const row = entitled(req);
    // BR15: only buyers' downloads count, not the seller testing their own file.
    if (row.seller_id !== req.user.id) db.prepare('UPDATE products SET downloads = downloads + 1 WHERE id = ?').run(row.id);
    res.set('Content-Type', 'text/plain; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="${slugify(row.title) || 'snippet'}.${EXT[row.language] || 'txt'}"`);
    res.send(row.code);
  });

  r.post('/products', auth.requireAuth, validate({ body: createBody }), (req, res) => {
    const b = req.valid.body;
    ensureCategory(b.categoryId);
    const info = db.prepare(
      `INSERT INTO products (seller_id, category_id, title, description, language, price_cents, code, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(req.user.id, b.categoryId, b.title, b.description, b.language, b.priceCents, b.code, b.status);
    setTags(db, info.lastInsertRowid, b.tags);
    res.status(201).json({ data: detail(getProduct(db, info.lastInsertRowid), { includeCode: true }) });
  });

  r.put('/products/:id', auth.requireAuth, validate({ params: id, body: updateBody }), (req, res) => {
    const b = req.valid.body;
    const row = getProduct(db, req.valid.params.id);
    // Other people's products look like they do not exist (404, not 403).
    if (!row || (row.seller_id !== req.user.id && req.user.role !== 'admin')) throw notFound('Product not found');
    if (b.status && row.status === 'removed') throw forbidden('This listing was removed by an admin');
    if (b.categoryId) ensureCategory(b.categoryId);
    db.prepare(
      `UPDATE products SET title=?, description=?, language=?, price_cents=?, code=?, category_id=?, status=?,
         updated_at=datetime('now') WHERE id=?`
    ).run(b.title ?? row.title, b.description ?? row.description, b.language ?? row.language,
      b.priceCents ?? row.price_cents, b.code ?? row.code, b.categoryId ?? row.category_id, b.status ?? row.status, row.id);
    if (b.tags) setTags(db, row.id, b.tags);
    res.json({ data: detail(getProduct(db, row.id), { includeCode: true }) });
  });

  // BR11: sold products are soft-deleted so order history and libraries keep working.
  r.delete('/products/:id', auth.requireAuth, validate({ params: id }), (req, res) => {
    const row = getProduct(db, req.valid.params.id);
    if (!row || (row.seller_id !== req.user.id && req.user.role !== 'admin')) throw notFound('Product not found');
    const sold = db.prepare('SELECT 1 FROM order_items WHERE product_id = ?').get(row.id);
    if (sold) db.prepare("UPDATE products SET status = 'removed', updated_at = datetime('now') WHERE id = ?").run(row.id);
    else db.prepare('DELETE FROM products WHERE id = ?').run(row.id);
    db.prepare('DELETE FROM cart_items WHERE product_id = ?').run(row.id);
    res.status(204).end();
  });

  return r;
};
