const hasPurchased = (db, userId, productId) =>
  !!db.prepare(
    `SELECT 1 FROM order_items oi JOIN orders o ON o.id = oi.order_id
     WHERE o.user_id = ? AND oi.product_id = ? AND o.status = 'paid'`
  ).get(userId, productId);

// BR2: full code is for the seller, an admin, or a buyer who has paid for it.
function canSeeCode(db, user, product) {
  if (!user) return false;
  if (user.role === 'admin' || product.seller_id === user.id) return true;
  return hasPurchased(db, user.id, product.id);
}

module.exports = { hasPurchased, canSeeCode };
