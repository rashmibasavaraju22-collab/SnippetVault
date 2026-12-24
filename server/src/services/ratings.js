// BR10: keep the cached rating columns on a product in step with its reviews.
function recalcRating(db, productId) {
  const r = db.prepare('SELECT COUNT(*) AS n, COALESCE(AVG(rating), 0) AS avg FROM reviews WHERE product_id = ?').get(productId);
  db.prepare('UPDATE products SET rating_avg = ?, rating_count = ? WHERE id = ?').run(r.avg, r.n, productId);
}

module.exports = { recalcRating };
