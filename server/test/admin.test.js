const test = require('node:test');
const assert = require('node:assert');
const { makeApp, register, createProduct, buy, makeAdmin, request } = require('./helpers');

async function world() {
  const ctx = makeApp();
  const admin = await register(ctx.app, 'root');
  makeAdmin(ctx.db, admin.user.id);
  const seller = await register(ctx.app, 'sam');
  const buyer = await register(ctx.app, 'bea');
  const p = await createProduct(seller, { priceCents: 1000 });
  return { ...ctx, admin, seller, buyer, p };
}

test('admin stats reflect the marketplace', async () => {
  const { admin, buyer, p } = await world();
  await buy(buyer, p);
  const s = (await admin.get('/admin/stats')).body.data;
  assert.strictEqual(s.users, 3);
  assert.strictEqual(s.products, 1);
  assert.strictEqual(s.orders, 1);
  assert.strictEqual(s.revenueCents, 1000);
  assert.strictEqual(s.topSellers[0].username, 'sam');
  assert.strictEqual(s.last30Days.length, 30);
});

test('suspending a user takes effect at once and hides their listings (BR13)', async () => {
  const { app, admin, seller, p } = await world();
  assert.strictEqual((await admin.patch(`/admin/users/${seller.user.id}`).send({ status: 'suspended' })).status, 200);
  assert.strictEqual((await seller.get('/auth/me')).status, 403);
  assert.strictEqual((await request(app).get(`/api/v1/products/${p.id}`)).status, 404);
  assert.strictEqual((await admin.patch(`/admin/users/${seller.user.id}`).send({ status: 'active' })).status, 200);
  assert.strictEqual((await seller.get('/auth/me')).status, 200);
});

test('the last admin cannot be demoted or suspended (BR14)', async () => {
  const { app, admin } = await world();
  assert.strictEqual((await admin.patch(`/admin/users/${admin.user.id}`).send({ role: 'user' })).status, 409);
  assert.strictEqual((await admin.patch(`/admin/users/${admin.user.id}`).send({ status: 'suspended' })).status, 409);
  const second = await register(app, 'second');
  assert.strictEqual((await admin.patch(`/admin/users/${second.user.id}`).send({ role: 'admin' })).status, 200);
  assert.strictEqual((await admin.patch(`/admin/users/${admin.user.id}`).send({ role: 'user' })).status, 200);
  assert.strictEqual((await admin.patch('/admin/users/9999').send({ role: 'user' })).status, 403); // no longer admin
});

test('admin can list users, filter, remove and restore products', async () => {
  const { app, admin, seller, p } = await world();
  assert.strictEqual((await admin.get('/admin/users')).body.meta.total, 3);
  assert.strictEqual((await admin.get('/admin/users?q=sam')).body.data.length, 1);
  assert.strictEqual((await admin.get('/admin/users?status=suspended')).body.data.length, 0);
  assert.strictEqual((await admin.patch(`/admin/products/${p.id}`).send({ status: 'removed' })).body.data.status, 'removed');
  assert.strictEqual((await request(app).get(`/api/v1/products/${p.id}`)).status, 404);
  assert.strictEqual((await seller.put(`/products/${p.id}`).send({ status: 'published' })).status, 403); // seller cannot undo a removal
  assert.strictEqual((await admin.get('/admin/products?status=removed')).body.meta.total, 1);
  assert.strictEqual((await admin.patch(`/admin/products/${p.id}`).send({ status: 'published' })).body.data.status, 'published');
  assert.strictEqual((await admin.patch('/admin/products/999').send({ status: 'removed' })).status, 404);
});
