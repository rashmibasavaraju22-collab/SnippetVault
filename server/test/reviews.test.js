const test = require('node:test');
const assert = require('node:assert');
const { makeApp, register, createProduct, buy, request, makeAdmin } = require('./helpers');

async function world() {
  const ctx = makeApp();
  const seller = await register(ctx.app, 'sam');
  const p = await createProduct(seller);
  return { ...ctx, seller, p };
}

test('only buyers can review, once each (BR9)', async () => {
  const { app, p } = await world();
  const buyer = await register(app, 'bea');
  const stranger = await register(app, 'stan');
  assert.strictEqual((await stranger.post(`/products/${p.id}/reviews`).send({ rating: 5 })).status, 403);
  assert.strictEqual((await request(app).post(`/api/v1/products/${p.id}/reviews`).send({ rating: 5 })).status, 401);
  await buy(buyer, p);
  assert.strictEqual((await buyer.post(`/products/${p.id}/reviews`).send({ rating: 0 })).status, 422);
  assert.strictEqual((await buyer.post(`/products/${p.id}/reviews`).send({ rating: 6 })).status, 422);
  assert.strictEqual((await buyer.post(`/products/${p.id}/reviews`).send({ rating: 4.5 })).status, 422);
  const ok = await buyer.post(`/products/${p.id}/reviews`).send({ rating: 5, comment: 'Saved me an hour.' });
  assert.strictEqual(ok.status, 201);
  assert.strictEqual(ok.body.data.user.username, 'bea');
  assert.strictEqual((await buyer.post(`/products/${p.id}/reviews`).send({ rating: 3 })).status, 409);
  assert.strictEqual((await buyer.post('/products/9999/reviews').send({ rating: 3 })).status, 404);
});

test('ratings are recalculated on create, edit and delete (BR10)', async () => {
  const { app, p, db } = await world();
  const b1 = await register(app, 'bea');
  const b2 = await register(app, 'ben');
  await buy(b1, p);
  await buy(b2, p);
  const r1 = (await b1.post(`/products/${p.id}/reviews`).send({ rating: 5 })).body.data;
  const r2 = (await b2.post(`/products/${p.id}/reviews`).send({ rating: 2, comment: 'Meh' })).body.data;
  const row = () => db.prepare('SELECT rating_avg, rating_count FROM products WHERE id = ?').get(p.id);
  assert.deepStrictEqual({ ...row() }, { rating_avg: 3.5, rating_count: 2 });

  assert.strictEqual((await b2.put(`/reviews/${r2.id}`).send({ rating: 4 })).status, 200);
  assert.strictEqual(row().rating_avg, 4.5);
  assert.strictEqual((await b2.put(`/reviews/${r1.id}`).send({ rating: 1 })).status, 404); // not theirs
  assert.strictEqual((await b2.del(`/reviews/${r1.id}`)).status, 404);

  const list = (await request(app).get(`/api/v1/products/${p.id}/reviews`)).body;
  assert.strictEqual(list.summary.count, 2);
  assert.strictEqual(list.summary.avg, 4.5);
  assert.deepStrictEqual(list.summary.distribution, { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 });
  assert.strictEqual(list.data.length, 2);

  assert.strictEqual((await b1.del(`/reviews/${r1.id}`)).status, 204);
  assert.deepStrictEqual({ ...row() }, { rating_avg: 4, rating_count: 1 });
  const detail = (await request(app).get(`/api/v1/products/${p.id}`)).body.data;
  assert.strictEqual(detail.ratingAvg, 4);
  assert.strictEqual(detail.ratingCount, 1);
});

test('admins can delete any review', async () => {
  const { app, db, p } = await world();
  const b = await register(app, 'bea');
  const admin = await register(app, 'root');
  makeAdmin(db, admin.user.id);
  await buy(b, p);
  const r = (await b.post(`/products/${p.id}/reviews`).send({ rating: 1, comment: 'rude' })).body.data;
  assert.strictEqual((await admin.del(`/reviews/${r.id}`)).status, 204);
  assert.strictEqual(db.prepare('SELECT rating_count FROM products WHERE id = ?').get(p.id).rating_count, 0);
});
