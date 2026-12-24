const test = require('node:test');
const assert = require('node:assert');
const { makeApp, register, createProduct, productBody, buy, request, makeAdmin } = require('./helpers');

test('create validates input and returns the product with code for the seller', async () => {
  const { app } = makeApp();
  const s = await register(app, 'sam');
  const ok = await s.post('/products').send(productBody({ tags: ['JS', 'js', ' utils '] }));
  assert.strictEqual(ok.status, 201);
  assert.deepStrictEqual(ok.body.data.tags, ['js', 'utils']); // normalised and de-duplicated
  assert.ok(ok.body.data.code);
  assert.strictEqual(ok.body.data.seller.username, 'sam');

  const bad = await s.post('/products').send({ title: 'x', language: 'klingon', priceCents: -5, code: '', categoryId: 999 });
  assert.strictEqual(bad.status, 422);
  const fields = bad.body.error.details.map((d) => d.field);
  for (const f of ['title', 'description', 'language', 'priceCents', 'code']) assert.ok(fields.includes(f), `missing ${f}`);
  assert.strictEqual((await s.post('/products').send(productBody({ categoryId: 999 }))).status, 422);
  assert.strictEqual((await s.post('/products').send(productBody({ priceCents: 99.5 }))).status, 422);
  assert.strictEqual((await s.post('/products').send(productBody({ tags: Array(9).fill('a') }))).status, 422);
  assert.strictEqual((await request(app).post('/api/v1/products').send(productBody())).status, 401);
});

test('only the owner (or an admin) can edit; others get 404', async () => {
  const { app, db } = makeApp();
  const s = await register(app, 'sam');
  const other = await register(app, 'otto');
  const p = await createProduct(s);
  const edit = await s.put(`/products/${p.id}`).send({ title: 'Better debounce', priceCents: 700, tags: ['x'] });
  assert.strictEqual(edit.status, 200);
  assert.strictEqual(edit.body.data.title, 'Better debounce');
  assert.deepStrictEqual(edit.body.data.tags, ['x']);
  assert.strictEqual((await other.put(`/products/${p.id}`).send({ title: 'Hijack!' })).status, 404);
  assert.strictEqual((await other.del(`/products/${p.id}`)).status, 404);
  assert.strictEqual((await s.put(`/products/${p.id}`).send({})).status, 422);
  const admin = await register(app, 'root');
  makeAdmin(db, admin.user.id);
  assert.strictEqual((await admin.put(`/products/${p.id}`).send({ title: 'Edited by admin' })).status, 200);
});

test('a partial update changes only the fields sent (a draft stays a draft)', async () => {
  const { app } = makeApp();
  const s = await register(app, 'sam');
  const p = await createProduct(s, { status: 'draft', tags: ['keep', 'me'] });
  const res = await s.put(`/products/${p.id}`).send({ title: 'Only the title changes' });
  assert.strictEqual(res.body.data.status, 'draft');
  assert.deepStrictEqual(res.body.data.tags, ['keep', 'me']);
  assert.strictEqual(res.body.data.priceCents, 500);
});

test('deleting: hard delete when unsold, soft delete when sold (BR11)', async () => {
  const { app, db } = makeApp();
  const s = await register(app, 'sam');
  const b = await register(app, 'bea');
  const unsold = await createProduct(s, { title: 'Unsold one' });
  const sold = await createProduct(s, { title: 'Sold one' });
  await buy(b, sold);
  assert.strictEqual((await s.del(`/products/${unsold.id}`)).status, 204);
  assert.strictEqual(db.prepare('SELECT COUNT(*) n FROM products WHERE id = ?').get(unsold.id).n, 0);
  assert.strictEqual((await s.del(`/products/${sold.id}`)).status, 204);
  assert.strictEqual(db.prepare('SELECT status FROM products WHERE id = ?').get(sold.id).status, 'removed');
  // the buyer still has it and the order history still works
  assert.strictEqual((await b.get('/me/library')).body.data.length, 1);
  assert.strictEqual((await b.get(`/products/${sold.id}/code`)).status, 200);
  assert.strictEqual((await request(app).get(`/api/v1/products/${sold.id}`)).status, 404);
});

test('seller listings and stats are scoped to the seller (BR12)', async () => {
  const { app } = makeApp();
  const s = await register(app, 'sam');
  const t = await register(app, 'tina');
  const b = await register(app, 'bea');
  const p1 = await createProduct(s, { title: 'One', priceCents: 500 });
  const p2 = await createProduct(s, { title: 'Two', priceCents: 1500 });
  await createProduct(s, { title: 'Draft', status: 'draft' });
  const theirs = await createProduct(t, { title: 'Tina thing', priceCents: 900 });
  await buy(b, p1, p2, theirs);

  const mine = await s.get('/seller/products');
  assert.strictEqual(mine.body.meta.total, 3);
  assert.strictEqual((await s.get('/seller/products?status=draft')).body.meta.total, 1);
  assert.strictEqual((await t.get('/seller/products')).body.meta.total, 1);

  const stats = (await s.get('/seller/stats')).body.data;
  assert.strictEqual(stats.totalSales, 2);
  assert.strictEqual(stats.totalEarningsCents, 2000); // Tina's 900 not included
  assert.strictEqual(stats.listings, 3);
  assert.strictEqual(stats.topProducts.length, 2);
  assert.strictEqual(stats.last30Days.length, 30);
  assert.strictEqual(stats.last30Days.reduce((n, d) => n + d.salesCount, 0), 2);
  assert.strictEqual((await t.get('/seller/stats')).body.data.totalEarningsCents, 900);
});

test('validation messages are plain English, not raw validator text', async () => {
  const { app } = makeApp();
  const s = await register(app, 'sam');
  const bad = await s.post('/products').send({ title: 'x', description: '', code: '', language: 'javascript', priceCents: 100, categoryId: 1 });
  assert.strictEqual(bad.status, 422);
  const msg = Object.fromEntries(bad.body.error.details.map((d) => [d.field, d.message]));
  assert.strictEqual(msg.title, 'Use at least 3 characters');
  assert.strictEqual(msg.description, 'Use at least 10 characters');
  assert.strictEqual(msg.code, 'This field is required');
  for (const m of Object.values(msg)) assert.doesNotMatch(m, /expected|Too small|Invalid input/);
});

test('price limits give a message with a unit a person can read', async () => {
  const { app } = makeApp();
  const s = await register(app, 'priya');
  const base = { title: 'Price probe', description: 'A long enough description.', code: 'x', language: 'javascript', categoryId: 1 };
  const high = await s.post('/products').send({ ...base, priceCents: 99900 });
  assert.strictEqual(high.status, 422);
  assert.match(high.body.error.details[0].message, /\$500/);
  const neg = await s.post('/products').send({ ...base, priceCents: -5 });
  assert.strictEqual(neg.body.error.details[0].message, 'Price cannot be negative');
});

test('a value of the wrong type is described as such, a missing one as required', async () => {
  const { app } = makeApp();
  const s = await register(app, 'tess');
  const bad = await s.get('/products?page=abc&limit=1.5');
  assert.strictEqual(bad.status, 422);
  const msg = Object.fromEntries(bad.body.error.details.map((d) => [d.field, d.message]));
  assert.strictEqual(msg.page, 'Must be a whole number');
  assert.strictEqual(msg.limit, 'Must be a whole number');
  const missing = await s.post('/products').send({ title: 'Some title here', description: 'long enough text', language: 'javascript', priceCents: 100, code: 'x' });
  assert.strictEqual(missing.body.error.details.find((d) => d.field === 'categoryId').message, 'This field is required');
});
