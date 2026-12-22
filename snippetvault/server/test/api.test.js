const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');

const app = createApp(createDb(':memory:'));
let token, other;

test('register + auth guard', async () => {
  assert.strictEqual((await request(app).get('/api/snippets')).status, 401);
  const r = await request(app).post('/api/auth/register').send({ username: 'alice', password: 'secret1' });
  assert.strictEqual(r.status, 201); token = r.body.token;
  assert.strictEqual((await request(app).post('/api/auth/register').send({ username: 'alice', password: 'secret1' })).status, 409);
  other = (await request(app).post('/api/auth/register').send({ username: 'bob', password: 'secret1' })).body.token;
  assert.strictEqual((await request(app).post('/api/auth/login').send({ username: 'alice', password: 'bad' })).status, 401);
});

test('snippet CRUD, tags, search, isolation', async () => {
  const auth = (t) => ({ Authorization: `Bearer ${t}` });
  assert.strictEqual((await request(app).post('/api/snippets').set(auth(token)).send({})).status, 400);
  const c = await request(app).post('/api/snippets').set(auth(token))
    .send({ title: 'Debounce', language: 'javascript', code: 'const d=1', tags: ['JS', 'utils'] });
  assert.strictEqual(c.status, 201); assert.deepStrictEqual(c.body.tags, ['js', 'utils']);
  const a = await request(app).post('/api/snippets').set(auth(token))
    .send({ title: 'Get users', type: 'api', method: 'get', url: 'https://x.io/users', headers: { Accept: 'application/json' }, code: '{}' });
  assert.strictEqual(a.body.method, 'GET'); assert.deepStrictEqual(a.body.headers, { Accept: 'application/json' });

  assert.strictEqual((await request(app).get('/api/snippets?q=debounce').set(auth(token))).body.length, 1);
  assert.strictEqual((await request(app).get('/api/snippets?tag=utils').set(auth(token))).body.length, 1);
  assert.strictEqual((await request(app).get('/api/snippets?type=api').set(auth(token))).body.length, 1);
  assert.strictEqual((await request(app).get('/api/snippets').set(auth(other))).body.length, 0);
  assert.strictEqual((await request(app).get(`/api/snippets/${c.body.id}`).set(auth(other))).status, 404);

  const u = await request(app).put(`/api/snippets/${c.body.id}`).set(auth(token)).send({ title: 'Debounce fn', tags: ['js'] });
  assert.strictEqual(u.body.title, 'Debounce fn'); assert.deepStrictEqual(u.body.tags, ['js']);
  assert.strictEqual((await request(app).patch(`/api/snippets/${c.body.id}/favorite`).set(auth(token))).body.is_favorite, true);
  assert.strictEqual((await request(app).get('/api/stats').set(auth(token))).body.favorites, 1);
  assert.strictEqual((await request(app).delete(`/api/snippets/${c.body.id}`).set(auth(token))).status, 204);
  assert.strictEqual((await request(app).get(`/api/snippets/${c.body.id}`).set(auth(token))).status, 404);
});
