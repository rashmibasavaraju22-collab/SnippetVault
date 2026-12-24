const test = require('node:test');
const assert = require('node:assert');
const { makeApp, register, createProduct, request, buy } = require('./helpers');

async function setup() {
  const { app, db } = makeApp();
  const seller = await register(app, 'sally');
  const code = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join('\n');
  const a = await createProduct(seller, { title: 'Debounce helper', priceCents: 500, language: 'javascript', tags: ['js', 'utils'], categoryId: 1, code });
  const b = await createProduct(seller, { title: 'Python retry decorator', description: 'Retry a flaky function with backoff.', priceCents: 1200, language: 'python', tags: ['python', 'retry'], categoryId: 2 });
  const c = await createProduct(seller, { title: 'Free SQL cheat sheet', description: 'Common SQL queries in one place.', priceCents: 0, language: 'sql', tags: ['sql'], categoryId: 3 });
  const draft = await createProduct(seller, { title: 'Secret draft', status: 'draft' });
  return { app, db, seller, a, b, c, draft };
}
const list = (app, qs = '') => request(app).get(`/api/v1/products${qs}`);

test('list returns published products with pagination meta and never the full code (BR1)', async () => {
  const { app, a } = await setup();
  const res = await list(app);
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.meta.total, 3); // draft hidden
  assert.strictEqual(res.body.meta.pages, 1);
  for (const p of res.body.data) assert.strictEqual(p.code, undefined);
  const full = await request(app).get(`/api/v1/products/${a.id}`);
  assert.strictEqual(full.body.data.code, undefined);
  assert.ok(full.body.data.preview.split('\n').length <= 8);
  assert.ok(!full.body.data.preview.includes('line 12'));
  assert.strictEqual(full.body.data.owned, false);
});

test('pagination', async () => {
  const { app } = await setup();
  const p1 = await list(app, '?limit=2&page=1');
  const p2 = await list(app, '?limit=2&page=2');
  assert.strictEqual(p1.body.data.length, 2);
  assert.strictEqual(p2.body.data.length, 1);
  assert.strictEqual(p1.body.meta.pages, 2);
  assert.notStrictEqual(p1.body.data[0].id, p2.body.data[0].id);
  assert.strictEqual((await list(app, '?limit=500')).status, 422);
  assert.strictEqual((await list(app, '?page=0')).status, 422);
});

test('filters work alone and together', async () => {
  const { app } = await setup();
  const titles = async (qs) => (await list(app, qs)).body.data.map((p) => p.title).sort();
  assert.deepStrictEqual(await titles('?q=debounce'), ['Debounce helper']);
  assert.deepStrictEqual(await titles('?q=backoff'), ['Python retry decorator']); // description
  assert.deepStrictEqual(await titles('?q=retry'), ['Python retry decorator']);
  assert.deepStrictEqual(await titles('?language=sql'), ['Free SQL cheat sheet']);
  assert.deepStrictEqual(await titles('?tag=utils'), ['Debounce helper']);
  assert.deepStrictEqual(await titles('?category=backend-and-apis'), ['Python retry decorator']);
  assert.deepStrictEqual(await titles('?free=true'), ['Free SQL cheat sheet']);
  assert.deepStrictEqual(await titles('?minPrice=600'), ['Python retry decorator']);
  assert.deepStrictEqual(await titles('?maxPrice=500'), ['Debounce helper', 'Free SQL cheat sheet']);
  assert.deepStrictEqual(await titles('?seller=SALLY&language=python'), ['Python retry decorator']);
});

test('invalid filters are rejected, not ignored', async () => {
  const { app } = await setup();
  assert.strictEqual((await list(app, '?minPrice=1000&maxPrice=100')).status, 422);
  assert.strictEqual((await list(app, '?sort=cheapest')).status, 422);
  assert.strictEqual((await list(app, '?minPrice=abc')).status, 422);
});

test('sort orders', async () => {
  const { app, db, a } = await setup();
  const ids = async (sort) => (await list(app, `?sort=${sort}`)).body.data.map((p) => p.priceCents);
  assert.deepStrictEqual(await ids('price_asc'), [0, 500, 1200]);
  assert.deepStrictEqual(await ids('price_desc'), [1200, 500, 0]);
  db.prepare('UPDATE products SET rating_avg = 4.8, rating_count = 5, sales_count = 9 WHERE id = ?').run(a.id);
  assert.strictEqual((await list(app, '?sort=rating')).body.data[0].id, a.id);
  assert.strictEqual((await list(app, '?sort=popular')).body.data[0].id, a.id);
});

test('search treats SQL and wildcard characters literally', async () => {
  const { app } = await setup();
  const inj = await list(app, `?q=${encodeURIComponent("' OR 1=1 --")}`);
  assert.strictEqual(inj.status, 200);
  assert.strictEqual(inj.body.data.length, 0);
  assert.strictEqual((await list(app, `?q=${encodeURIComponent('%')}`)).body.data.length, 0);
  assert.strictEqual((await list(app, `?tag=${encodeURIComponent("x' OR '1'='1")}`)).body.data.length, 0);
  assert.strictEqual((await list(app)).body.meta.total, 3); // table still there
});

test('drafts, removed items and suspended sellers are hidden', async () => {
  const { app, db, seller, draft, a } = await setup();
  assert.strictEqual((await request(app).get(`/api/v1/products/${draft.id}`)).status, 404);
  assert.strictEqual((await seller.get(`/products/${draft.id}`)).status, 200); // owner can see
  db.prepare("UPDATE products SET status = 'removed' WHERE id = ?").run(a.id);
  assert.strictEqual((await request(app).get(`/api/v1/products/${a.id}`)).status, 404);
  db.prepare("UPDATE users SET status = 'suspended' WHERE id = ?").run(seller.user.id);
  assert.strictEqual((await list(app)).body.meta.total, 0); // BR13
});

test('categories list product counts; owner detail includes code, buyers get it via /code', async () => {
  const { app, seller, a } = await setup();
  const cats = await request(app).get('/api/v1/categories');
  assert.strictEqual(cats.body.data.length, 8);
  assert.strictEqual(cats.body.data.find((c) => c.slug === 'web-frontend').productCount, 1);
  assert.ok((await seller.get(`/products/${a.id}`)).body.data.code.includes('line 1'));
  assert.strictEqual((await request(app).get('/api/v1/products/abc')).status, 422);
  assert.strictEqual((await request(app).get('/api/v1/products/9999')).status, 404);
  const buyer = await register(app, 'bella');
  assert.strictEqual((await buyer.get(`/products/${a.id}/code`)).status, 403);
  await buy(buyer, a);
  assert.strictEqual((await buyer.get(`/products/${a.id}`)).body.data.owned, true);
});
