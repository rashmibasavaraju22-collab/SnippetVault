const test = require('node:test');
const assert = require('node:assert');
const { makeApp, register, createProduct, buy, card, request } = require('./helpers');

async function world() {
  const ctx = makeApp();
  const seller = await register(ctx.app, 'sam');
  const buyer = await register(ctx.app, 'bea');
  const p1 = await createProduct(seller, { title: 'Cheap thing', priceCents: 500 });
  const p2 = await createProduct(seller, { title: 'Pricey thing', priceCents: 1500 });
  const free = await createProduct(seller, { title: 'Free thing', priceCents: 0 });
  return { ...ctx, seller, buyer, p1, p2, free };
}

test('cart add, duplicate, remove and clear', async () => {
  const { buyer, p1, p2 } = await world();
  const add = await buyer.post('/cart/items').send({ productId: p1.id });
  assert.strictEqual(add.status, 201);
  assert.strictEqual(add.body.data.totalCents, 500);
  assert.strictEqual((await buyer.post('/cart/items').send({ productId: p1.id })).status, 409);
  await buyer.post('/cart/items').send({ productId: p2.id });
  assert.strictEqual((await buyer.get('/cart')).body.data.totalCents, 2000);
  assert.strictEqual((await buyer.del(`/cart/items/${p1.id}`)).status, 204);
  assert.strictEqual((await buyer.del(`/cart/items/${p1.id}`)).status, 404);
  assert.strictEqual((await buyer.del('/cart')).status, 204);
  assert.strictEqual((await buyer.get('/cart')).body.data.items.length, 0);
  assert.strictEqual((await buyer.post('/cart/items').send({ productId: 99999 })).status, 404);
  assert.strictEqual((await buyer.post('/cart/items').send({ productId: 'x' })).status, 422);
});

test('you cannot buy your own snippet (BR3), a draft (BR5), or one you own (BR4)', async () => {
  const { seller, buyer, p1, app } = await world();
  assert.strictEqual((await seller.post('/cart/items').send({ productId: p1.id })).status, 403);
  const draft = await createProduct(seller, { title: 'Hidden draft', status: 'draft' });
  assert.strictEqual((await buyer.post('/cart/items').send({ productId: draft.id })).status, 409);
  assert.strictEqual((await buy(buyer, p1)).status, 201);
  assert.strictEqual((await buyer.post('/cart/items').send({ productId: p1.id })).status, 409);
  assert.strictEqual((await request(app).get('/api/v1/cart')).status, 401);
});

test('checkout happy path: server-side total, order, entitlement, cart cleared', async () => {
  const { buyer, p1, p2, db } = await world();
  await buyer.post('/cart/items').send({ productId: p1.id });
  await buyer.post('/cart/items').send({ productId: p2.id });
  const res = await buyer.post('/checkout').send({ payment: card, totalCents: 1 }); // client total is ignored (BR7)
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.data.totalCents, 2000);
  assert.strictEqual(res.body.data.items.length, 2);
  assert.match(res.body.data.paymentRef, /^MOCK-/);
  assert.strictEqual((await buyer.get('/cart')).body.data.items.length, 0);
  assert.strictEqual((await buyer.get('/me/library')).body.meta.total, 2);
  assert.strictEqual((await buyer.get(`/products/${p1.id}/code`)).status, 200);
  assert.strictEqual(db.prepare('SELECT sales_count FROM products WHERE id = ?').get(p1.id).sales_count, 1);
  assert.strictEqual((await buyer.get('/orders')).body.meta.total, 1);
  assert.strictEqual((await buyer.get(`/orders/${res.body.data.id}`)).status, 200);
});

test('order history keeps the price and title from purchase time (BR8)', async () => {
  const { seller, buyer, p1 } = await world();
  const order = (await buy(buyer, p1)).body.data;
  await seller.put(`/products/${p1.id}`).send({ title: 'Renamed', priceCents: 9900 });
  const again = (await buyer.get(`/orders/${order.id}`)).body.data;
  assert.strictEqual(again.items[0].title, 'Cheap thing');
  assert.strictEqual(again.items[0].priceCents, 500);
});

test('declined card: 402 and nothing is written', async () => {
  const { buyer, p1, db } = await world();
  await buyer.post('/cart/items').send({ productId: p1.id });
  const res = await buyer.post('/checkout').send({ payment: { ...card, cardNumber: '4000 0000 0000 0002' } });
  assert.strictEqual(res.status, 402);
  assert.strictEqual(res.body.error.code, 'PAYMENT_DECLINED');
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 0);
  assert.strictEqual((await buyer.get('/cart')).body.data.items.length, 1); // cart kept
});

test('checkout validation: empty cart, missing or bad payment', async () => {
  const { buyer, p1 } = await world();
  assert.strictEqual((await buyer.post('/checkout').send({ payment: card })).status, 400);
  await buyer.post('/cart/items').send({ productId: p1.id });
  assert.strictEqual((await buyer.post('/checkout').send({})).status, 422);
  assert.strictEqual((await buyer.post('/checkout').send({ payment: { ...card, expiry: '01/20' } })).status, 422);
  assert.strictEqual((await buyer.post('/checkout').send({ payment: { ...card, cvc: '1' } })).status, 422);
  assert.strictEqual((await buyer.post('/checkout').send({ payment: { ...card, cardNumber: 'abcd' } })).status, 422);
});

test('stale cart: an item that became unavailable blocks checkout with details (BR5)', async () => {
  const { buyer, p1, p2, db } = await world();
  await buyer.post('/cart/items').send({ productId: p1.id });
  await buyer.post('/cart/items').send({ productId: p2.id });
  db.prepare("UPDATE products SET status = 'removed' WHERE id = ?").run(p2.id);
  const cart = (await buyer.get('/cart')).body.data;
  assert.strictEqual(cart.items.find((i) => i.productId === p2.id).issue, 'unavailable');
  assert.strictEqual(cart.totalCents, 500);
  const res = await buyer.post('/checkout').send({ payment: card });
  assert.strictEqual(res.status, 409);
  assert.deepStrictEqual(res.body.error.details, [{ productId: p2.id, issue: 'unavailable' }]);
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 0);
});

test('free carts need no payment', async () => {
  const { buyer, free } = await world();
  await buyer.post('/cart/items').send({ productId: free.id });
  const res = await buyer.post('/checkout').send({});
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.data.totalCents, 0);
  assert.strictEqual((await buyer.get(`/products/${free.id}/code`)).status, 200);
});

test('checkout is atomic through the real endpoint: a failure after the card is charged rolls back and refunds (BR6)', async () => {
  const { buyer, p1, p2, db } = await world();
  await buyer.post('/cart/items').send({ productId: p1.id });
  await buyer.post('/cart/items').send({ productId: p2.id });
  // Make the last step of the purchase (bumping a sales counter) fail for real, inside the database.
  db.exec("CREATE TRIGGER boom BEFORE UPDATE OF sales_count ON products BEGIN SELECT RAISE(ABORT, 'boom'); END;");
  const payments = require('../src/services/mockPayment');
  const refunds = [];
  const realRefund = payments.refund;
  payments.refund = (ref) => { refunds.push(ref); return realRefund(ref); };
  let res;
  try { res = await buyer.post('/checkout').send({ payment: card }); } finally { payments.refund = realRefund; }
  assert.strictEqual(res.status, 500);
  assert.strictEqual(res.body.error.code, 'INTERNAL');
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 0);
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM order_items').get().n, 0);
  assert.strictEqual(db.prepare('SELECT sales_count FROM products WHERE id = ?').get(p1.id).sales_count, 0);
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM cart_items WHERE user_id = ?').get(buyer.user.id).n, 2);
  assert.strictEqual(refunds.length, 1, 'the charge was refunded exactly once');
  assert.match(refunds[0], /^MOCK-/);
  // With the fault gone the same cart checks out normally.
  db.exec('DROP TRIGGER boom');
  assert.strictEqual((await buyer.post('/checkout').send({ payment: card })).status, 201);
});

test('a declined card writes nothing and refunds nothing', async () => {
  const { buyer, p1, db } = await world();
  await buyer.post('/cart/items').send({ productId: p1.id });
  const payments = require('../src/services/mockPayment');
  let refunds = 0;
  const realRefund = payments.refund;
  payments.refund = (ref) => { refunds += 1; return realRefund(ref); };
  let res;
  try { res = await buyer.post('/checkout').send({ payment: { ...card, cardNumber: '4000 0000 0000 0002' } }); } finally { payments.refund = realRefund; }
  assert.strictEqual(res.status, 402);
  assert.strictEqual(refunds, 0, 'nothing was charged, so nothing is refunded');
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 0);
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM cart_items WHERE user_id = ?').get(buyer.user.id).n, 1);
});

test('the database itself refuses a second purchase and a self purchase (BR3, BR4)', async () => {
  const { buyer, seller, p1, db } = await world();
  await buy(buyer, p1);
  const order = db.prepare("INSERT INTO orders (user_id, total_cents, status, payment_ref) VALUES (?, 500, 'paid', 'X')").run(buyer.user.id);
  const insert = (orderId, sellerId) => db.prepare('INSERT INTO order_items (order_id, product_id, seller_id, title_snapshot, price_cents) VALUES (?, ?, ?, ?, ?)')
    .run(orderId, p1.id, sellerId, p1.title, 500);
  assert.throws(() => insert(order.lastInsertRowid, seller.user.id), /ALREADY_PURCHASED/);
  const own = db.prepare("INSERT INTO orders (user_id, total_cents, status, payment_ref) VALUES (?, 500, 'paid', 'Y')").run(seller.user.id);
  assert.throws(() => insert(own.lastInsertRowid, seller.user.id), /OWN_PRODUCT/);
});

test('five checkouts at once for one cart make exactly one order and one charge', async () => {
  const { buyer, p1, db } = await world();
  await buyer.post('/cart/items').send({ productId: p1.id });
  const payments = require('../src/services/mockPayment');
  let charges = 0;
  const realCharge = payments.charge;
  payments.charge = (...a) => { charges += 1; return realCharge(...a); };
  let results;
  try { results = await Promise.all([1, 2, 3, 4, 5].map(() => buyer.post('/checkout').send({ payment: card }))); } finally { payments.charge = realCharge; }
  assert.strictEqual(results.filter((r) => r.status === 201).length, 1);
  assert.strictEqual(results.filter((r) => r.status === 400).length, 4);
  assert.strictEqual(charges, 1, 'the card was charged once');
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM orders').get().n, 1);
  assert.strictEqual(db.prepare('SELECT sales_count FROM products WHERE id = ?').get(p1.id).sales_count, 1);
});

test("orders belong to their buyer: other users get 404", async () => {
  const { app, buyer, p1 } = await world();
  const order = (await buy(buyer, p1)).body.data;
  const nosy = await register(app, 'nosy');
  assert.strictEqual((await nosy.get(`/orders/${order.id}`)).status, 404);
  assert.strictEqual((await nosy.get('/orders')).body.meta.total, 0);
});

test('code access and downloads (BR2, BR15)', async () => {
  const { app, buyer, seller, p1, db } = await world();
  const stranger = await register(app, 'stan');
  assert.strictEqual((await stranger.get(`/products/${p1.id}/code`)).status, 403);
  assert.strictEqual((await stranger.get(`/products/${p1.id}/download`)).status, 403);
  assert.strictEqual((await request(app).get(`/api/v1/products/${p1.id}/code`)).status, 401);
  await buy(buyer, p1);
  const dl = await buyer.get(`/products/${p1.id}/download`);
  assert.strictEqual(dl.status, 200);
  assert.match(dl.headers['content-disposition'], /attachment; filename="cheap-thing\.js"/);
  assert.ok(dl.text.includes('debounce'));
  assert.strictEqual(db.prepare('SELECT downloads FROM products WHERE id = ?').get(p1.id).downloads, 1);
  assert.strictEqual((await seller.get(`/products/${p1.id}/download`)).status, 200);
  assert.strictEqual(db.prepare('SELECT downloads FROM products WHERE id = ?').get(p1.id).downloads, 1); // seller's own download not counted
});
