const { transaction } = require('../db');
const { AppError, badRequest, invalid } = require('../middleware/errors');
const { hasPurchased } = require('./entitlement');
const payments = require('./mockPayment');

// Cart contents with a per-item `issue` (null when the item can be bought).
function loadCart(db, userId) {
  const rows = db.prepare(
    `SELECT p.id, p.title, p.language, p.price_cents, p.status, p.seller_id, u.username AS seller_username,
            u.status AS seller_status, ci.added_at
     FROM cart_items ci JOIN products p ON p.id = ci.product_id JOIN users u ON u.id = p.seller_id
     WHERE ci.user_id = ? ORDER BY ci.added_at, p.id`
  ).all(userId);
  const items = rows.map((r) => {
    let issue = null;
    if (r.status !== 'published' || r.seller_status !== 'active') issue = 'unavailable';
    else if (r.seller_id === userId) issue = 'own';
    else if (hasPurchased(db, userId, r.id)) issue = 'owned';
    return {
      productId: r.id, title: r.title, language: r.language, priceCents: r.price_cents,
      seller: { id: r.seller_id, username: r.seller_username }, issue,
    };
  });
  const totalCents = items.filter((i) => !i.issue).reduce((s, i) => s + i.priceCents, 0);
  return { items, totalCents, issues: items.filter((i) => i.issue).map((i) => ({ productId: i.productId, issue: i.issue })) };
}

// BR6: the whole checkout runs inside ONE transaction that takes the write lock first (BEGIN IMMEDIATE).
// The cart is read, checked, charged and turned into an order while that lock is held, so two checkouts for
// the same user can never both pass the checks, whether they come from a double click or another process.
// If saving fails after the card was charged, the charge is refunded. With a real gateway you would
// charge with an idempotency key and keep a "pending" order instead of holding the lock during the call.
function checkout(db, userId, payment) {
  let charged = null;
  try {
    return transaction(db, () => {
      const cart = loadCart(db, userId);
      if (!cart.items.length) throw badRequest('Your cart is empty');
      if (cart.issues.length) {
        throw new AppError(409, 'CONFLICT', 'Some items in your cart can no longer be bought', cart.issues);
      }
      // BR7: the total is always computed here, from current prices.
      const total = cart.totalCents;
      let ref = 'FREE';
      if (total > 0) {
        if (!payment) throw invalid('Validation failed', [{ field: 'payment', message: 'Payment details are required' }]);
        charged = payments.charge(payment, total);
        ref = charged.ref;
      }
      const order = db.prepare('INSERT INTO orders (user_id, total_cents, status, payment_ref) VALUES (?, ?, ?, ?)')
        .run(userId, total, 'paid', ref);
      const orderId = Number(order.lastInsertRowid);
      for (const item of cart.items) {
        // BR8: snapshot the title and price at purchase time.
        db.prepare('INSERT INTO order_items (order_id, product_id, seller_id, title_snapshot, price_cents) VALUES (?, ?, ?, ?, ?)')
          .run(orderId, item.productId, item.seller.id, item.title, item.priceCents);
        db.prepare('UPDATE products SET sales_count = sales_count + 1 WHERE id = ?').run(item.productId);
      }
      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);
      return orderId;
    });
  } catch (err) {
    if (charged) payments.refund(charged.ref); // the order was rolled back, so give the money back
    // The database itself refuses a second purchase of the same snippet or buying your own listing (BR3, BR4).
    if (/ALREADY_PURCHASED|OWN_PRODUCT/.test(String(err.message))) {
      throw new AppError(409, 'CONFLICT', 'Some items in your cart can no longer be bought');
    }
    throw err;
  }
}

function loadOrder(db, orderId) {
  const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  if (!o) return null;
  const items = db.prepare('SELECT product_id, title_snapshot, price_cents FROM order_items WHERE order_id = ? ORDER BY id').all(orderId);
  return {
    id: o.id, totalCents: o.total_cents, status: o.status, paymentRef: o.payment_ref, createdAt: o.created_at,
    items: items.map((i) => ({ productId: i.product_id, title: i.title_snapshot, priceCents: i.price_cents })),
  };
}

module.exports = { loadCart, checkout, loadOrder };
