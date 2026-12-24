const test = require('node:test');
const assert = require('node:assert');
const { makeApp, request, register, productBody } = require('./helpers');

test('health, docs and unknown routes', async () => {
  const { app } = makeApp();
  const h = await request(app).get('/api/v1/health');
  assert.strictEqual(h.status, 200);
  assert.strictEqual(h.body.status, 'ok');
  assert.strictEqual(h.body.db, 'ok');
  const spec = await request(app).get('/api/openapi.json');
  assert.strictEqual(spec.body.openapi, '3.0.3');
  assert.ok(Object.keys(spec.body.paths).length >= 25);
  assert.strictEqual((await request(app).get('/api/docs/')).status, 200);
  const nope = await request(app).get('/api/v1/does-not-exist');
  assert.strictEqual(nope.status, 404);
  assert.strictEqual(nope.body.error.code, 'NOT_FOUND');
});

test('malformed and oversized bodies get clean JSON errors', async () => {
  const { app } = makeApp();
  const bad = await request(app).post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{ nope');
  assert.strictEqual(bad.status, 400);
  assert.strictEqual(bad.body.error.code, 'BAD_REQUEST');
  const user = await register(app, 'sam');
  const big = await user.post('/products').send(productBody({ code: 'x'.repeat(1_100_000) }));
  assert.strictEqual(big.status, 413);
});

test('security headers are set and x-powered-by is hidden', async () => {
  const { app } = makeApp();
  const res = await request(app).get('/api/v1/health');
  assert.strictEqual(res.headers['x-powered-by'], undefined);
  assert.strictEqual(res.headers['x-content-type-options'], 'nosniff');
});

test('the API rate limit returns 429', async () => {
  const { app } = makeApp({ rateLimit: true, apiLimit: 3 });
  const codes = [];
  for (let i = 0; i < 5; i++) codes.push((await request(app).get('/api/v1/health')).status);
  assert.deepStrictEqual(codes, [200, 200, 200, 429, 429]);
});
